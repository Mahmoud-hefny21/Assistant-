import { Router } from "express";
import { OAuth2Client } from "google-auth-library";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { actor, ensure, Failure, hash } from "./auth.ts";
import { db } from "./db.ts";
import { seal, unseal } from "./vault.ts";
import { normalize } from "../../../packages/shared/records.ts";
import { midnight } from "../../../packages/shared/day.ts";
import { initial, setup } from "../../../packages/shared/settings.ts";
import type { Account, User, Prisma } from "./generated/client.ts";
export const google = Router();
const scopes = {
	send: "https://www.googleapis.com/auth/gmail.send",
	gmail: "https://www.googleapis.com/auth/gmail.readonly",
	calendar: "https://www.googleapis.com/auth/calendar.events",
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
import { lease } from "./runner.ts";
import { changes } from "./live.ts";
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
				automatic: true,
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
	await db.challenge.deleteMany({ where: { expires: { lte: new Date() } } });
	await db.challenge.create({
		data: {
			key: hash(state),
			binding: actor(res).id,
			kind,
			nonce,
			expires: new Date(Date.now() + 300000),
		},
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
	try {
		await connect(req.query, actor(res));
		res.redirect(303, "/#connections");
	} catch (error) {
		console.warn("google connect", (error as Error).message);
		const reason = req.query.error === "access_denied" ? "cancelled" : "failed";
		res.redirect(303, "/?google=" + reason + "#connections");
	}
});
async function connect(query: Record<string, unknown>, user: User) {
	const state = z.uuid().parse(query.state);
	const [flow] = await db.$queryRaw<
		{ kind: keyof typeof scopes; nonce: string }[]
	>`DELETE FROM "Challenge" WHERE "key"=${hash(state)} AND binding=${user.id} AND expires>${new Date()} AND kind IN ('gmail','calendar','send') RETURNING kind,nonce`;
	ensure(flow);
	const client = oauth();
	const { tokens } = await client.getToken(z.string().parse(query.code));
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
		update: { secret, automatic: false, status: "authorized" },
	});
}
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
	extendedProperties?: { private?: { assistant?: string } };
};
// Copies an approved meeting into every connected Google Calendar (admin's and owner's).
export async function pushEvent(item: {
	id: string;
	title: string;
	body: string;
	start: Date;
	end: Date;
}) {
	const accounts = await db.account.findMany({
		where: { provider: "calendar", secret: { not: "" } },
	});
	let failed = false;
	for (const a of accounts)
		try {
			const client = oauth();
			client.setCredentials({
				refresh_token: unseal(
					a.secret,
					[a.userId, a.provider, a.address].join(":"),
				),
			});
			await client.request({
				url: "https://www.googleapis.com/calendar/v3/calendars/primary/events",
				method: "POST",
				data: {
					// our own id, so a repeat cannot make a second event
					id: item.id.replaceAll("-", ""),
					summary: item.title,
					description: item.body,
					start: { dateTime: item.start.toISOString() },
					end: { dateTime: item.end.toISOString() },
					extendedProperties: { private: { assistant: item.id } },
				},
				timeout: 10000,
			});
		} catch (e) {
			const code = (e as { response?: { status: number } }).response?.status;
			if (code !== 409) {
				console.warn("calendar push", code);
				failed = true;
			}
		}
	return !accounts.length ? "none" : failed ? "failed" : "added";
}
export async function ingestEvent(a: Account, u: User, e: GEvent) {
	// an event this app wrote is already a record here: importing it would show it twice
	if (e.extendedProperties?.private?.assistant) return;
	const where = { accountId_external: { accountId: a.id, external: e.id } };
	const old = await db.item.findUnique({ where });
	if (old?.meta && (old.meta as { stamp: string }).stamp === e.updated) return;
	if (e.status === "cancelled" && !old) return;
	// Google sends all-day events as dates; store them as whole days in the company time zone.
	const allDay = !!e.start?.date && !e.start.dateTime && !!e.end?.date;
	let start = e.start?.dateTime || old?.start,
		end = e.end?.dateTime || old?.end;
	if (allDay) {
		const row = await db.setup.findUnique({ where: { id: 1 } });
		const zone = (row ? setup.parse(row.data) : initial).timezone;
		start = midnight(e.start!.date!, zone);
		end = midnight(e.end!.date!, zone);
	}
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
		meta: {
			stamp: e.updated,
			syncedVersion: (old?.version || 0) + 1,
			...(allDay && { allDay: "1" }),
		},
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
	const params = new URLSearchParams({
		maxResults: a.provider === "gmail" ? "5" : "20",
	});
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
		const deadline = Date.now() + 80000;
		for (const ref of refs) {
			const key = { accountId: a.id, external: ref.id };
			if (await db.item.findUnique({ where: { accountId_external: key } }))
				continue;
			if (Date.now() > deadline)
				return { status: "more", checkpoint: a.checkpoint, synced: a.synced };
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

google.post("/google/:id/:action", async (req, res) => {
	const u = actor(res),
		id = z.uuid().parse(req.params.id);
	const action = z
		.enum(["disconnect", "sync", "enable", "disable"])
		.parse(req.params.action);
	await accountAction(id, u, action);
	res.json({ ok: true });
});
export async function accountAction(
	id: string,
	u: User,
	action: "disconnect" | "sync" | "enable" | "disable" | "automatic",
) {
	return lease("account:" + id, async () => {
		const a = await db.account.findFirst({
			where: {
				id,
				userId: u.id,
				provider: { in: ["gmail", "calendar", "send"] },
			},
		});
		ensure(a && a.secret);
		if (action === "enable" || action === "disable") {
			ensure(a.provider !== "send");
			await db.account.update({
				where: { id },
				data: { automatic: action === "enable" },
			});
			return;
		}
		if (action === "automatic") ensure(a.automatic && a.provider !== "send");
		const client = oauth();
		const refresh_token = unseal(
			a.secret,
			[u.id, a.provider, a.address].join(":"),
		);
		client.setCredentials({ refresh_token });

		try {
			if (action === "disconnect") {
				await client.revokeToken(refresh_token);
				await db.account.update({
					where: { id },
					data: { secret: "", automatic: false, status: "revoked" },
				});
			} else {
				ensure(a.provider !== "send");
				await db.account.update({
					where: { id },
					data: await sync(a, u, client),
				});
			}
			changes.emit("changed", u.id);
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
		}
	});
}
