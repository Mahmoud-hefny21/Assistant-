import { Router } from "express";
import { z } from "zod";
import { actor, ensure, Failure } from "./auth.ts";
import { db } from "./db.ts";
import { visible } from "./records.ts";
import { oauth } from "./google.ts";
import { unseal } from "./vault.ts";
import type { User, Account, Item } from "./generated/client.ts";
export const outbound = Router();
const email = z.email().max(254);
export function mime(to: string, title: string, body: string) {
	const subject = Buffer.from(title).toString("base64");
	const encoded = Buffer.from(body)
		.toString("base64")
		.match(/.{1,76}/g)
		?.join("\r\n");
	ensure(encoded, 400, "empty");
	return Buffer.from(
		[
			"To: " + email.parse(to),
			"Subject: =?UTF-8?B?" + subject + "?=",
			"MIME-Version: 1.0",
			"Content-Type: text/plain; charset=utf-8",
			"Content-Transfer-Encoding: base64",
			"",
			encoded,
		].join("\r\n"),
	).toString("base64url");
}
async function gmail(a: Account, item: Item, to: string) {
	const client = oauth();
	client.setCredentials({
		refresh_token: unseal(
			a.secret,
			[a.userId, a.provider, a.address].join(":"),
		),
	});
	const { token } = await client.getAccessToken();
	ensure(token);
	const response = await fetch(
		"https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
		{
			method: "POST",
			redirect: "error",
			headers: {
				Authorization: "Bearer " + token,
				"Content-Type": "application/json",
			},
			body: JSON.stringify({ raw: mime(to, item.title, item.body) }),
			signal: AbortSignal.timeout(15000),
		},
	);
	ensure(response.ok, 502, "provider");
	return z
		.string()
		.min(1)
		.parse((await response.json()).id);
}
import { sendMeta } from "./meta.ts";
const schema = z
	.object({
		id: z.uuid(),
		version: z.number().int().positive(),
		account: z.uuid(),
		to: z.union([email, z.string().regex(/^\d{6,15}$/)]),
		confirm: z.literal("send"),
	})
	.strict();
export async function deliver(
	u: User,
	input: unknown,
	key: string,
	send = gmail,
) {
	const d = schema.parse(input);
	const a = await db.account.findFirst({
		where: {
			id: d.account,
			userId: u.id,
			provider: email.safeParse(d.to).success ? "send" : "meta",
			status: "authorized",
		},
	});
	ensure(a && a.secret);
	const { delivery, item } = await db.$transaction(async (tx) => {
		await tx.$queryRaw`SELECT id FROM "Item" WHERE id=${d.id}::uuid FOR UPDATE`;
		const item = await tx.item.findFirst({
			where: {
				...visible(u),
				id: d.id,
				kind: "draft",
				state: "open",
				version: d.version,
			},
		});
		ensure(
			item &&
				(item.scope === "shared" || item.author === u.id) &&
				item.body.trim(),
			409,
			"conflict",
		);
		if (a.provider === "meta") {
			ensure(
				process.env.META_APPROVED === "yes" &&
					process.env.META_SEND_APPROVED === "yes" &&
					a.address === process.env.META_PHONE_ID &&
					item.parentId &&
					item.body.length <= 4096,
			);
			const parent = await tx.item.findFirst({
				where: {
					id: item.parentId,
					kind: "message",
					accountId: a.id,
					author: u.id,
					sourceAt: {
						gt: new Date(Date.now() - 23 * 3600000),
						lte: new Date(),
					},
				},
			});
			ensure(
				parent && (parent.meta as { sender: string }).sender === d.to,
				403,
				"window",
			);
		}
		ensure(
			!(await tx.delivery.findFirst({
				where: { itemId: d.id, state: { in: ["running", "unknown"] } },
			})),
			409,
			"reconcile",
		);
		await tx.audit.create({
			data: { userId: u.id, request: key, target: d.id, action: "send" },
		});
		const delivery = await tx.delivery.create({
			data: {
				itemId: d.id,
				accountId: a.id,
				recipient: d.to,
				version: d.version,
				state: "running",
			},
		});
		return { delivery, item };
	});
	try {
		const external = await (a.provider === "meta" ? sendMeta : send)(
			a,
			item,
			d.to,
		);
		await db.delivery.update({
			where: { id: delivery.id },
			data: { state: "accepted", external },
		});
		return delivery.id;
	} catch {
		await db.delivery.update({
			where: { id: delivery.id },
			data: { state: "unknown" },
		});
		throw new Failure(502, "reconcile");
	}
}
outbound.post("/send", async (req, res) =>
	res.json({
		id: await deliver(
			actor(res),
			req.body,
			z.uuid().parse(req.get("Idempotency-Key")),
		),
	}),
);
outbound.get("/deliveries/:id", async (req, res) => {
	const u = actor(res);
	res.json(
		await db.delivery.findMany({
			where: {
				itemId: z.uuid().parse(req.params.id),
				item: visible(u),
				account: { userId: u.id },
			},
			select: {
				id: true,
				state: true,
				recipient: true,
				created: true,
				version: true,
			},
			take: 20,
			orderBy: { created: "desc" },
		}),
	);
});
