import { Router, raw } from "express";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { db } from "./db.ts";
import { ensure, actor, hash } from "./auth.ts";
import { seal, unseal } from "./vault.ts";
import { changes } from "./live.ts";
import { normalize } from "../../../packages/shared/records.ts";
import type { Account, Item } from "./generated/client.ts";
export const inbound = Router();
export const meta = Router();
const digits = z.string().regex(/^\d{6,25}$/);
function enabled() {
	ensure(
		process.env.META_APPROVED === "yes" &&
			process.env.META_APP_SECRET &&
			process.env.META_VERIFY_TOKEN &&
			process.env.META_PHONE_ID &&
			process.env.META_BUSINESS_ID,
		503,
		"configuration",
	);
}
function endpoint() {
	enabled();
	const version = z
		.string()
		.regex(/^v\d+\.\d+$/)
		.parse(process.env.META_VERSION);
	return (
		"https://graph.facebook.com/" +
		version +
		"/" +
		digits.parse(process.env.META_PHONE_ID)
	);
}
export function signed(raw: Buffer, signature: string, secret: string) {
	const expected =
		"sha256=" + createHmac("sha256", secret).update(raw).digest("hex");
	return (
		/^sha256=[a-f0-9]{64}$/.test(signature) &&
		timingSafeEqual(Buffer.from(expected), Buffer.from(signature))
	);
}
meta.get("/meta", async (_req, res) => {
	const a = await db.account.findFirst({
		where: {
			userId: actor(res).id,
			provider: "meta",
			address: process.env.META_PHONE_ID || "",
		},
		select: { id: true, status: true },
	});
	res.json({
		account: a,
		enabled: process.env.META_APPROVED === "yes" && actor(res).role === "owner",
		send:
			process.env.META_SEND_APPROVED === "yes" &&
			process.env.META_APPROVED === "yes",
	});
});
meta.post("/meta", async (req, res) => {
	const user = actor(res);
	ensure(user.role === "owner" && req.body.consent === true);
	const url = endpoint();
	const address = digits.parse(process.env.META_PHONE_ID);
	const identity = { userId: user.id, provider: "meta", address };
	if (req.body.disconnect === true) {
		await db.account.updateMany({
			where: identity,
			data: { status: "revoked", secret: "" },
		});
		res.json({ ok: true });
		return;
	}
	const token = process.env.META_TOKEN;
	ensure(token, 503, "configuration");
	const r = await fetch(url + "?fields=id,display_phone_number", {
		headers: { Authorization: "Bearer " + token },
		signal: AbortSignal.timeout(10000),
	});
	ensure(r.ok, 502, "provider");
	const data = await r.json();
	ensure(
		data.id === address &&
			String(data.display_phone_number).replace(/\D/g, "") ===
				(user.profile as { phone: string }).phone?.slice(1),
	);
	const secret = seal(token, user.id + ":meta:" + address);
	await db.account.upsert({
		where: { userId_provider_address: identity },
		create: { ...identity, status: "authorized", secret },
		update: { status: "authorized", secret },
	});
	res.json({ ok: true });
});
inbound.get("/meta/webhook", (req, res) => {
	enabled();
	ensure(
		req.query["hub.mode"] === "subscribe" &&
			// hashing first makes the compare constant-time whatever the lengths
			timingSafeEqual(
				Buffer.from(hash(String(req.query["hub.verify_token"]))),
				Buffer.from(hash(process.env.META_VERIFY_TOKEN!)),
			),
	);
	res
		.type("text/plain")
		.send(z.string().max(200).parse(req.query["hub.challenge"]));
});
const message = z
	.object({
		id: z.string().min(1),
		from: digits,
		timestamp: z.string().regex(/^\d{1,12}$/),
		type: z.string(),
		text: z.object({ body: z.string() }).optional(),
	})
	.passthrough();
const event = z.object({
	object: z.literal("whatsapp_business_account"),
	entry: z.array(
		z.object({
			id: digits,
			changes: z.array(
				z.object({
					field: z.literal("messages"),
					value: z.object({
						metadata: z.object({ phone_number_id: digits }),
						messages: z.array(message).optional(),
						statuses: z
							.array(
								z.object({ id: z.string(), status: z.string() }).passthrough(),
							)
							.optional(),
					}),
				}),
			),
		}),
	),
});
inbound.post(
	"/meta/webhook",
	raw({ type: "application/json", limit: "1mb", inflate: false }),
	async (req, res) => {
		enabled();
		ensure(
			Buffer.isBuffer(req.body) &&
				signed(
					req.body,
					req.get("x-hub-signature-256") || "",
					process.env.META_APP_SECRET!,
				),
		);
		const payload = event.parse(JSON.parse(req.body.toString("utf8")));
		const a = await db.account.findFirst({
			where: {
				provider: "meta",
				address: process.env.META_PHONE_ID,
				status: "authorized",
				user: { role: "owner" },
			},
		});
		ensure(a, 503, "configuration");
		await db.$transaction(async (tx) => {
			for (const entry of payload.entry) {
				ensure(entry.id === process.env.META_BUSINESS_ID);
				for (const { value } of entry.changes) {
					ensure(value.metadata.phone_number_id === a.address);
					for (const m of value.messages || []) {
						const title = "WhatsApp · +" + m.from,
							body = m.text?.body || "[" + m.type + "]";
						const item = await tx.item.upsert({
							where: {
								accountId_external: { accountId: a.id, external: m.id },
							},
							create: {
								kind: "message",
								scope: "private",
								author: a.userId,
								accountId: a.id,
								external: m.id,
								sourceAt: new Date(Number(m.timestamp) * 1000),
								body,
								title,
								search: normalize(title + " " + body),
								meta: {
									channel: "WhatsApp",
									sender: m.from,
									original: JSON.stringify(m),
								},
							},
							update: {},
						});
						await tx.alert.createMany({
							data: [
								{
									itemId: item.id,
									userId: a.userId,
									version: 1,
									type: "received",
								},
							],
							skipDuplicates: true,
						});
					}
					for (const s of value.statuses || [])
						if (["delivered", "read", "failed"].includes(s.status))
							await tx.delivery.updateMany({
								where: {
									accountId: a.id,
									external: s.id,
									state: {
										in:
											s.status === "read"
												? ["accepted", "delivered"]
												: ["accepted"],
									},
								},
								data: { state: s.status },
							});
				}
			}
		});
		changes.emit("changed", a.userId);
		res.sendStatus(200);
	},
);
export async function sendMeta(a: Account, item: Item, to: string) {
	ensure(
		process.env.META_SEND_APPROVED === "yes" &&
			a.address === process.env.META_PHONE_ID,
	);
	const token = unseal(a.secret, a.userId + ":meta:" + a.address);
	const r = await fetch(endpoint() + "/messages", {
		method: "POST",
		redirect: "error",
		headers: {
			Authorization: "Bearer " + token,
			"Content-Type": "application/json",
		},
		body: JSON.stringify({
			messaging_product: "whatsapp",
			to,
			type: "text",
			text: { body: item.body, preview_url: false },
		}),
		signal: AbortSignal.timeout(15000),
	});
	ensure(r.ok, 502, "provider");
	return z
		.string()
		.min(1)
		.parse((await r.json()).messages[0].id);
}
