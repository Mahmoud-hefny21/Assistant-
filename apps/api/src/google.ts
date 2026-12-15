import { Router } from "express";
import { OAuth2Client } from "google-auth-library";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { actor, ensure, Failure } from "./auth.ts";
import { db } from "./db.ts";
import { seal, unseal } from "./vault.ts";
import { normalize } from "../../../packages/shared/records.ts";
import type { Account, User, Prisma } from "./generated/client.ts";
export const google = Router();
const scopes = {
	send: "https://www.googleapis.com/auth/gmail.send",
	gmail: "https://www.googleapis.com/auth/gmail.readonly",
	calendar: "https://www.googleapis.com/auth/calendar.readonly",
};
const provider = z.enum(["gmail", "calendar", "send"]);
export function oauth() {
	const {
		GOOGLE_CLIENT_ID: id,
		GOOGLE_CLIENT_SECRET: secret,
		BASE_URL: base,
	} = process.env;
	ensure(
		id &&
			secret &&
			base &&
			Buffer.from(process.env.ENCRYPTION_KEY || "", "base64").length === 32,
		503,
		"configuration",
	);
	return new OAuth2Client(id, secret, base + "/api/v1/google/callback");
}
const states = new Map<
	string,
	{ id: string; until: number; kind: keyof typeof scopes; nonce: string }
>();
google.get("/google", async (_req, res) => {
	res.json(
		await db.account.findMany({
			where: {
				userId: actor(res).id,
				provider: { in: ["gmail", "calendar", "send"] },
			},
			select: {
				id: true,
				provider: true,
				address: true,
				synced: true,
				status: true,
			},
		}),
	);
});
google.post("/google/connect", async (req, res) => {
	const kind = provider.parse(req.body.provider);
	const state = randomUUID(),
		nonce = randomUUID();
	const client = oauth();
	for (const [k, v] of states) if (v.until < Date.now()) states.delete(k);
	ensure(states.size < 32, 429, "limit");
	states.set(state, {
		kind,
		id: actor(res).id,
		until: Date.now() + 300000,
		nonce,
	});
	res.json({
		url: client.generateAuthUrl({
			scope: ["openid", "email", scopes[kind]],
			state,
			nonce,
			prompt: "consent select_account",
			access_type: "offline",
		}),
	});
});
google.get("/google/callback", async (req, res) => {
	const user = actor(res);
	const state = z.uuid().parse(req.query.state);
	const flow = states.get(state);
	ensure(flow && flow.id === user.id && flow.until > Date.now());
	states.delete(state);
	const client = oauth();
	const { tokens } = await client.getToken(z.string().parse(req.query.code));
	ensure(
		tokens.id_token &&
			tokens.refresh_token &&
			tokens.scope?.split(" ").includes(scopes[flow.kind]),
	);
	const p = (
		await client.verifyIdToken({
			idToken: tokens.id_token,
			audience: process.env.GOOGLE_CLIENT_ID,
		})
	).getPayload();
	ensure(
		p?.email_verified &&
			p.email &&
			(p as typeof p & { nonce: string }).nonce === flow.nonce,
	);
	const address = p.email.toLowerCase();
	ensure(
		address === user.email ||
			address === (user.profile as { gmail?: string }).gmail?.toLowerCase(),
	);
	const identity = { userId: user.id, provider: flow.kind, address };
	const secret = seal(
		tokens.refresh_token,
		[user.id, flow.kind, address].join(":"),
	);
	await db.account.upsert({
		where: { userId_provider_address: identity },
		create: { ...identity, secret, status: "authorized" },
		update: { secret, status: "authorized" },
	});
	res.redirect("/#connections");
});
export function messageText(part: MailPart): string {
	return [
		part.mimeType === "text/plain" && part.body?.data
			? Buffer.from(part.body.data, "base64url").toString("utf8")
			: "",
		...(part.parts || []).map(messageText),
	]
		.filter(Boolean)
		.join("\n");
}
type MailPart = {
	mimeType?: string;
	body?: { data?: string };
	parts?: MailPart[];
	headers?: { name: string; value: string }[];
};
type GEvent = {
	id: string;
	summary?: string;
	description?: string;
	status: string;
	updated: string;
	start?: { dateTime?: string; date?: string };
	end?: { dateTime?: string; date?: string };
};
export async function ingestEvent(a: Account, u: User, e: GEvent) {
	const where = { accountId_external: { accountId: a.id, external: e.id } };
	const old = await db.item.findUnique({ where });
	if (old?.meta && (old.meta as { stamp: string }).stamp === e.updated) return;
	if (e.status === "cancelled" && !old) return;
	const start = e.start?.dateTime || old?.start,
		end = e.end?.dateTime || old?.end;
	const title = e.summary || old?.title || "(Untitled)";
	const body = e.description || old?.body || "";
	const data: Prisma.ItemUncheckedCreateInput = {
		accountId: a.id,
		external: e.id,
		author: u.id,
		kind: "event",
		scope: u.role === "admin" ? "internal" : "private",
		start,
		end,
		title,
		body,
		search: normalize(title + " " + body),
		meta: { stamp: e.updated, syncedVersion: (old?.version || 0) + 1 },
		sourceAt: e.updated,
		state: e.status === "cancelled" ? "cancelled" : "open",
	};
	if (
		!start ||
		!end ||
		(old &&
			old.version !== (old.meta as { syncedVersion?: number }).syncedVersion &&
			old.state !== "conflict")
	) {
		await db.item.upsert({
			where,
			create: {
				...data,
				kind: "note",
				state: "conflict",
				meta: { stamp: e.updated, externalEvent: JSON.stringify(e) },
			},
			update: {
				meta: { stamp: e.updated, externalEvent: JSON.stringify(e) },
				version: { increment: 1 },
			},
		});
		return;
	}
	const save = (state: string) =>
		db.item.upsert({
			where,
			create: { ...data, state },
			update: { ...data, state, version: { increment: 1 } },
		});
	try {
		await save(data.state!);
	} catch (err) {
		const problem = err as {
			meta?: { driverAdapterError?: { cause?: { originalCode?: string } } };
		};
		if (problem.meta?.driverAdapterError?.cause?.originalCode !== "23P01")
			throw err;
		await save("conflict");
	}
	if (old)
		await db.alert.deleteMany({
			where: { itemId: old.id, type: "24h", version: { lte: old.version } },
		});
}
async function sync(a: Account, u: User, client: OAuth2Client) {
	const cp = JSON.parse(a.checkpoint || "{}") as {
		page?: string;
		sync?: string;
		anchor?: string;
	};
	const params = new URLSearchParams({ maxResults: "20" });
	if (cp.page) params.set("pageToken", cp.page);
	let next: string | undefined,
		token = cp.sync;
	if (a.provider === "calendar") {
		if (cp.sync) params.set("syncToken", cp.sync);
		params.set("singleEvents", "true");
		params.set("showDeleted", "true");
		const { data } = await client.request<{
			items: GEvent[];
			nextPageToken?: string;
			nextSyncToken?: string;
		}>({
			url:
				"https://www.googleapis.com/calendar/v3/calendars/primary/events?" +
				params,
			timeout: 15000,
		});
		for (const e of data.items) await ingestEvent(a, u, e);
		next = data.nextPageToken;
		token = data.nextSyncToken || cp.sync;
	} else {
		const url = "https://gmail.googleapis.com/gmail/v1/users/me/";
		if (!cp.sync && !cp.anchor)
			cp.anchor = (
				await client.request<{ historyId: string }>({
					url: url + "profile",
					timeout: 15000,
				})
			).data.historyId;
		type Ref = { id: string };
		let refs: Ref[];
		if (cp.sync) {
			params.set("startHistoryId", cp.sync);
			params.set("historyTypes", "messageAdded");
			const { data } = await client.request<{
				history?: { messagesAdded?: { message: Ref }[] }[];
				nextPageToken?: string;
				historyId: string;
			}>({ url: url + "history?" + params, timeout: 15000 });
			refs =
				data.history?.flatMap(
					(h) => h.messagesAdded?.map((m) => m.message) || [],
				) || [];
			next = data.nextPageToken;
			if (!next) token = data.historyId;
		} else {
			const { data } = await client.request<{
				messages?: Ref[];
				nextPageToken?: string;
			}>({ url: url + "messages?" + params, timeout: 15000 });
			refs = data.messages || [];
			next = data.nextPageToken;
		}
		for (const ref of refs) {
			const key = { accountId: a.id, external: ref.id };
			if (await db.item.findUnique({ where: { accountId_external: key } }))
				continue;
			const { data: m } = await client.request<{
				internalDate: string;
				threadId: string;
				payload: MailPart;
			}>({
				url: url + "messages/" + encodeURIComponent(ref.id),
				timeout: 15000,
			});
			const header = (name: string) =>
				m.payload.headers?.find((h) => h.name.toLowerCase() === name)?.value ||
				"";
			const title = header("subject") || "(No subject)",
				body = messageText(m.payload);
			await db.item.create({
				data: {
					...key,
					author: u.id,
					scope: u.role === "owner" ? "private" : "internal",
					kind: "message",
					title,
					body,
					sourceAt: new Date(Number(m.internalDate)),
					search: normalize(title + " " + body + " " + header("from")),
					meta: {
						thread: m.threadId,
						sender: header("from"),
						original: JSON.stringify(m.payload),
					},
				},
			});
		}
		if (!cp.sync && !next) token = cp.anchor;
	}
	return {
		checkpoint: JSON.stringify({
			page: next,
			sync: token,
			anchor: token ? undefined : cp.anchor,
		}),
		synced: new Date(),
		status: next ? "more" : "synced",
	};
}
const running = new Set<string>();
google.post("/google/:id/:action", async (req, res) => {
	const u = actor(res);
	const id = z.uuid().parse(req.params.id);
	const a = await db.account.findFirst({
		where: {
			id,
			userId: u.id,
			provider: { in: ["gmail", "calendar", "send"] },
		},
	});
	ensure(a && a.secret);
	ensure(!running.has(id), 409, "busy");
	const client = oauth();
	const refresh_token = unseal(
		a.secret,
		[u.id, a.provider, a.address].join(":"),
	);
	client.setCredentials({ refresh_token });
	running.add(id);
	try {
		if (req.params.action === "disconnect") {
			await client.revokeToken(refresh_token);
			await db.account.update({
				where: { id },
				data: { secret: "", status: "revoked" },
			});
		} else {
			ensure(req.params.action === "sync" && a.provider !== "send");
			await db.account.update({
				where: { id },
				data: await sync(a, u, client),
			});
		}
		res.json({ ok: true });
	} catch (e) {
		const code = (e as { response?: { status: number } }).response?.status;
		const restart = code === 410 || (code === 404 && a.provider === "gmail");
		await db.account.update({
			where: { id },
			data: {
				status: restart ? "resync" : "error",
				checkpoint: restart ? null : undefined,
			},
		});
		throw new Failure(502, "provider");
	} finally {
		running.delete(id);
	}
});
