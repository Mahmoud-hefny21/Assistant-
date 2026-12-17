import { Router } from "express";
import { z } from "zod";
import { actor, ensure } from "./auth.ts";
import { db } from "./db.ts";
import type { User, Prisma, Item } from "./generated/client.ts";
import {
	normalize,
	kinds,
	recoverable,
} from "../../../packages/shared/records.ts";
import { recovery } from "./recovery.ts";
import { changes } from "./live.ts";
export const records = Router();
records.use(recovery);
export function visible(u: User): Prisma.ItemWhereInput {
	return {
		previousState: null,
		OR: [
			{ scope: "shared" },
			{ scope: u.role === "owner" ? "private" : "internal", author: u.id },
			{ scope: "confidential", author: u.id },
			{ viewerId: u.id },
			...(u.role === "admin" ? [{ scope: "review" as const }] : []),
		],
	};
}
const date = z.iso.datetime().nullable();
const schema = z
	.object({
		kind: z.enum(kinds),
		title: z.string().trim().min(1).max(180),
		body: z.string().max(20000),
		scope: z.enum(["shared", "private", "internal", "confidential"]),
		state: z.enum([
			"open",
			"in_progress",
			"blocked",
			"completed",
			"cancelled",
			"accepted",
			"declined",
		]),
		priority: z.number().int().min(0).max(3),
		start: date,
		end: date,
		assignee: z.uuid().nullable(),
		parentId: z.uuid().nullable(),
		version: z.number().int().nonnegative(),
		repeat: z
			.object({
				frequency: z.enum(["daily", "weekly"]),
				count: z.number().int().min(2).max(26),
			})
			.strict()
			.optional(),
	})
	.strict();
export async function alert(
	tx: Prisma.TransactionClient,
	item: Item,
	by: string,
) {
	const targets = await tx.user.findMany({ where: { id: { not: by } } });
	for (const u of targets)
		if (
			await tx.item.findFirst({
				where: { ...visible(u), id: item.id },
				select: { id: true },
			})
		)
			await tx.alert.create({
				data: {
					itemId: item.id,
					userId: u.id,
					version: item.version,
					type: "change",
				},
			});
}
import type { RequestHandler } from "express";
import { nearName } from "../../../packages/shared/fuzzy.ts";
import { period } from "./period.ts";
const listItems: RequestHandler = async (req, res) => {
	const u = actor(res);
	const { kind, q, cursor, parent, from, to, filter } = z
		.object({
			kind: z.enum(kinds).optional(),
			q: z.string().max(150).default(""),
			filter: z
				.enum([
					"mine",
					"completed",
					"overdue",
					"pending",
					"snoozed",
					"approved",
					"rejected",
				])
				.optional(),
			cursor: z.uuid().optional(),
			parent: z.uuid().optional(),
			from: z.iso.datetime().optional(),
			to: z.iso.datetime().optional(),
		})
		.parse(req.method === "POST" ? req.body : req.query);
	const search = normalize(q);
	const where: Prisma.ItemWhereInput = {
		...visible(u),
		kind,
		parentId: parent,
		AND: search
			? [...new Set(search.split(/\s+/))].map((term) => ({
					search: { contains: term.replace(/[\\%_]/g, "\\$&") },
				}))
			: undefined,
		start: from ? { gte: from, lt: to } : undefined,
		...(filter === "mine"
			? { assignee: u.id }
			: filter === "overdue"
				? {
						start: { lt: new Date() },
						state: { notIn: ["completed", "cancelled", "declined"] },
					}
				: filter
					? { state: filter }
					: // Review lists only what still needs a look
						kind === "proposal" && !search
						? { state: { in: ["pending", "snoozed"] } }
						: {}),
	};
	if (cursor)
		ensure(
			await db.item.findFirst({
				where: { ...visible(u), id: cursor },
				select: { id: true },
			}),
			404,
			"missing",
		);
	const rows = await db.item.findMany({
		where,
		orderBy: [{ updated: "desc" }, { id: "desc" }],
		take: 41,
		...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
		omit: {
			body: true,
			meta: true,
			search: true,
			digest: true,
			external: true,
			accountId: true,
		},
	});
	if (
		!rows.length &&
		!cursor &&
		search.length >= 4 &&
		(!kind || kind === "contact")
	) {
		const candidates = await db.item.findMany({
			where: { ...where, kind: "contact", AND: undefined },
			orderBy: { updated: "desc" },
			take: 200,
			omit: {
				body: true,
				meta: true,
				search: true,
				digest: true,
				external: true,
				accountId: true,
			},
		});
		rows.push(
			...candidates.filter((c) => nearName(c.title, search)).slice(0, 40),
		);
	}
	res.json({
		rows: rows.slice(0, 40),
		next: rows.length > 40 ? rows[39].id : null,
	});
};
records.get("/items", listItems);
records.post("/search", listItems);
records.get("/item/:id", async (req, res) => {
	const row = await db.item.findFirst({
		where: { ...visible(actor(res)), id: z.uuid().parse(req.params.id) },
		omit: { search: true, digest: true },
	});
	ensure(row, 404, "missing");
	const { external, accountId, ...entry } = row;
	res.json({
		...entry,
		canTrash:
			row.author === actor(res).id &&
			external === null &&
			accountId === null &&
			recoverable.some((k) => k === row.kind),
	});
});
records.get("/agenda", async (req, res) => {
	const u = actor(res);
	const { from, to } = z
		.object({ from: z.iso.datetime(), to: z.iso.datetime() })
		.parse(req.query);
	const span = Date.parse(to) - Date.parse(from);
	ensure(span > 0 && span <= 32 * 86400000, 400, "invalid");
	const range: Prisma.ItemWhereInput = {
		kind: "event",
		start: { lt: to },
		end: { gt: from },
		state: { not: "cancelled" },
	};
	const [events, busy] = await Promise.all([
		db.item.findMany({
			where: { ...visible(u), ...range },
			orderBy: { start: "asc" },
			select: { id: true, start: true, end: true, title: true, state: true },
			take: 201,
		}),
		db.item.findMany({
			where: {
				...range,
				author: { not: u.id },
				scope: { not: "shared" },
				OR: [{ viewerId: null }, { viewerId: { not: u.id } }],
				state: "open",
			},
			select: { start: true, end: true },
			orderBy: { start: "asc" },
			take: 201,
		}),
	]);
	res.json({
		events: events.slice(0, 200),
		busy: busy.slice(0, 200),
		limited: events.length > 200 || busy.length > 200,
	});
});
records.get("/report", async (req, res) => {
	const days = z.enum(["1", "7"]).parse(req.query.days);
	const now = new Date(),
		until = new Date(+now + Number(days) * 86400000);
	const allowed = visible(actor(res));
	const due: Prisma.ItemWhereInput = {
		...allowed,
		kind: { in: ["task", "request", "document"] },
		state: { notIn: ["completed", "cancelled", "declined"] },
	};
	const select = { id: true, title: true, start: true, updated: true };
	const [overdue, meetings, upcoming, briefings] = await Promise.all([
		db.item.findMany({
			select,
			where: { ...due, start: { lt: now } },
			orderBy: { start: "asc" },
			take: 40,
		}),
		db.item.findMany({
			select,
			where: {
				...allowed,
				kind: "event",
				state: "open",
				start: { gte: now, lt: until },
			},
			orderBy: { start: "asc" },
			take: 40,
		}),
		db.item.findMany({
			select,
			where: { ...due, start: { gte: now, lt: until } },
			orderBy: { start: "asc" },
			take: 40,
		}),
		db.item.findMany({
			select,
			where: {
				...allowed,
				kind: "briefing",
				updated: { gte: new Date(+now - Number(days) * 86400000) },
			},
			orderBy: { updated: "desc" },
			take: 20,
		}),
	]);
	res.json({ overdue, meetings, due: upcoming, briefings });
});
const closed = ["completed", "declined", "cancelled", "rejected", "approved"];
const fields = {
	id: true,
	title: true,
	start: true,
	end: true,
	kind: true,
	priority: true,
	state: true,
};
records.get("/home", async (req, res) => {
	const u = actor(res);
	const { from, to } = z
		.object({ from: z.iso.datetime(), to: z.iso.datetime() })
		.parse(req.query);
	ensure(+new Date(to) - +new Date(from) <= 90000000, 400, "invalid");
	const open = {
		...visible(u),
		state: { notIn: [...closed, "snoozed"] },
	};
	const events: Prisma.ItemWhereInput = {
		kind: "event",
		state: { not: "cancelled" },
		start: { lt: to },
		end: { gt: from },
	};
	const [
		counts,
		agenda,
		busy,
		tasks,
		updates,
		brief,
		alerts,
		decisions,
		replies,
		done,
		due,
		meetings,
		upcoming,
	] = await Promise.all([
		db.item.groupBy({ by: ["kind"], where: open, _count: true }),
		db.item.findMany({
			where: { ...events, ...visible(u) },
			select: fields,
			orderBy: { start: "asc" },
			take: 100,
		}),
		db.item.findMany({
			where: {
				...events,
				author: { not: u.id },
				scope: { not: "shared" },
				OR: [{ viewerId: null }, { viewerId: { not: u.id } }],
			},
			select: { start: true, end: true },
			take: 100,
		}),
		db.item.findMany({
			where: { ...open, kind: "task" },
			orderBy: [{ priority: "desc" }, { start: "asc" }],
			select: fields,
			take: 6,
		}),
		db.item.findMany({
			where: {
				...open,
				kind: {
					in:
						u.role === "admin"
							? ["message", "note", "proposal"]
							: ["message", "note"],
				},
			},
			orderBy: { updated: "desc" },
			select: fields,
			take: 5,
		}),
		db.item.findFirst({
			where: {
				...open,
				kind: "briefing",
				updated: { gte: from, lt: to },
				meta: { path: ["origin"], equals: "approved" },
			},
			orderBy: { updated: "desc" },
			select: { id: true, title: true, body: true },
		}),
		db.alert.count({
			where: { userId: u.id, read: false, item: visible(u) },
		}),
		db.item.findMany({
			where: {
				...open,
				kind: "request",
				state: "open",
				AND: [{ OR: [{ assignee: u.id }, { assignee: null }] }],
			},
			orderBy: [{ priority: "desc" }, { start: "asc" }],
			take: 4,
			select: fields,
		}),
		db.item.findMany({
			where: {
				...open,
				kind: "draft",
				state: "open",
				deliveries: {
					none: { state: { in: ["running", "accepted", "unknown"] } },
				},
				parent: { ...visible(u), kind: "message" },
			},
			orderBy: { updated: "desc" },
			take: 4,
			select: { ...fields, parent: { select: { title: true, meta: true } } },
		}),
		db.item.count({
			where: {
				...visible(u),
				kind: "task",
				state: "completed",
				updated: { gte: from, lt: to },
			},
		}),
		db.item.count({ where: { ...open, kind: "task", start: { lt: to } } }),
		// the summary cards: everything still ahead, not only today
		db.item.count({
			where: { ...open, kind: "event", end: { gt: new Date() } },
		}),
		db.item.count({
			where: {
				...open,
				kind: "task",
				AND: [{ OR: [{ start: null }, { start: { gte: new Date() } }] }],
			},
		}),
	]);
	res.json({
		done,
		due,
		meetings,
		upcoming,
		counts: Object.fromEntries(counts.map((c) => [c.kind, c._count])),
		decisions,
		replies: replies.map(({ parent, ...row }) => ({
			...row,
			sender: String(
				(parent?.meta as { sender?: string })?.sender || parent?.title || "",
			).slice(0, 120),
		})),
		agenda,
		busy,
		tasks,
		updates,
		brief,
		alerts,
	});
});
// Local, deterministic answers over records the caller may already see; nothing leaves the server.
// shortcut: a fixed 24h day offset (UAE has no DST), use the setup timezone if that changes.
records.post("/ask", async (req, res) => {
	const u = actor(res);
	const { q, from } = z
		.object({ q: z.string().trim().min(1).max(300), from: z.iso.datetime() })
		.strict()
		.parse(req.body);
	const text = normalize(q);
	const day = 86400000,
		start = +new Date(from),
		now = new Date();
	const open = { ...visible(u), state: { notIn: closed } };
	const between = (a: number, b: number) => ({
		gte: new Date(a),
		lt: new Date(b),
	});
	const find = (where: Prisma.ItemWhereInput, take = 8) =>
		db.item.findMany({
			where: { ...open, ...where },
			select: fields,
			orderBy: [{ start: "asc" }, { id: "asc" }],
			take,
		});
	if (/remind|remember|فكرني|ذكرني|نبهني|متنسانيش/.test(text))
		return void res.json({
			intent: "remind",
			title: q.slice(0, 180),
			items: [],
		});
	// "meetings next week" asks about meetings only
	const only = /meeting|appointment|اجتماع|ميعاد|مواعيد/.test(text)
		? "event"
		: /\btasks?\b|مهم[هة]|مهام|تاسك/.test(text)
			? "task"
			: null;
	const kind = only ?? { in: ["event" as const, "task" as const] };
	// looking back: a summary of the past week
	if (
		/week|اسبوع|السبوع/.test(text) &&
		/summar|recap|last week|past week|لخص|ملخص|اللي فات|الماضي/.test(text)
	) {
		const win = { gte: new Date(+now - 7 * day), lt: now };
		const [completed, meetings, messages, briefings] = await Promise.all([
			db.item.count({
				where: {
					...visible(u),
					kind: "task",
					state: "completed",
					updated: win,
				},
			}),
			db.item.count({
				where: {
					...visible(u),
					kind: "event",
					state: { not: "cancelled" },
					start: win,
				},
			}),
			db.item.count({
				where: { ...visible(u), kind: "message", created: win },
			}),
			db.item.findMany({
				where: {
					...visible(u),
					kind: "briefing",
					updated: win,
					meta: { path: ["origin"], equals: "approved" },
				},
				select: fields,
				orderBy: { updated: "desc" },
				take: 5,
			}),
		]);
		return void res.json({
			intent: "week",
			stats: { completed, meetings, messages },
			items: briefings,
		});
	}
	if (/overdue|\blate\b|متاخر|اتاخر|فات/.test(text)) {
		const items = await find({
			kind: { in: ["task", "request"] },
			start: { lt: now },
		});
		return void res.json({ intent: "overdue", items });
	}
	if (
		/waiting|reply|respond|unanswered|مستني|منتظر|ينتظر|مردتش|ماردتش|(^|\s)رد(\s|$)/.test(
			text,
		)
	) {
		const [drafts, requests] = await Promise.all([
			find({
				kind: "draft",
				state: "open",
				parent: { ...visible(u), kind: "message" },
			}),
			find({ kind: "request", state: "open", assignee: u.id }),
		]);
		return void res.json({
			intent: "waiting",
			items: [...drafts, ...requests],
		});
	}
	const when = period(text, start);
	if (when) {
		const items = await find({ kind, start: between(when.from, when.to) }, 20);
		const span = when.to - when.from === day;
		return void res.json({
			intent:
				span && when.from === start
					? "today"
					: span && when.from === start + day
						? "tomorrow"
						: "period",
			from: new Date(when.from).toISOString(),
			to: new Date(when.to).toISOString(),
			items,
		});
	}
	// words that say nothing about which record is wanted
	const filler = new Set(
		"ورايا حاجه حاجة what whats do does did i my me we have has got the a an is are of for to in on any show list find about please next upcoming coming meeting meetings appointment appointments task tasks schedule ايه اية عندي انا في من عن على هو هي ورايا وريني هات فين الجاي الجاية القادم القادمة اجتماع اجتماعات الاجتماع الاجتماعات ميعاد مواعيد المواعيد مهمة مهام المهام".split(
			" ",
		),
	);
	const words = text
		.replace(/['’]/g, "")
		.split(/[\s?؟!.,،]+/)
		.filter((w) => w.length > 1);
	const terms = [...new Set(words.filter((w) => !filler.has(w)))].slice(0, 6);
	// "what's next?", "my meetings", "ورايا ايه": everything still ahead
	if (!terms.length && words.length) {
		const items = await find(
			only === "event"
				? { kind, end: { gt: now } }
				: { kind, start: { gte: new Date(start) } },
			/next|الجاي|القادم/.test(text) && only ? 1 : 20,
		);
		return void res.json({ intent: "upcoming", items });
	}
	const items = !terms.length
		? []
		: await find(
				{
					AND: terms.map((term) => ({
						search: { contains: term.replace(/[\\%_]/g, "\\$&") },
					})),
				},
				6,
			);
	res.json({ intent: "search", items });
});
records.post("/items{/:id}", async (req, res) => {
	const u = actor(res),
		id = z.uuid().optional().parse(req.params.id),
		request = z.uuid().parse(req.get("Idempotency-Key"));
	const data = schema.parse(req.body);
	ensure(!["proposal", "briefing", "message", "fact"].includes(data.kind));
	ensure(
		data.scope === "shared" ||
			data.scope === "confidential" ||
			data.scope === (u.role === "owner" ? "private" : "internal"),
	);
	ensure(
		data.kind === "task" ||
			data.kind === "request" ||
			["open", "cancelled"].includes(data.state),
		400,
		"invalid",
	);
	ensure(!data.assignee || data.scope === "shared" || data.assignee === u.id);
	ensure(
		data.kind !== "event" ||
			(data.start && data.end && Date.parse(data.start) < Date.parse(data.end)),
		400,
		"invalid",
	);
	const { version, repeat, ...values } = data;
	const change = { ...values, search: normalize(data.title + " " + data.body) };
	const result = await db.$transaction(async (tx) => {
		const old = await tx.audit.findUnique({
			where: { userId_request: { userId: u.id, request } },
		});
		if (old) return old.target;
		if (data.parentId)
			ensure(
				await tx.item.findFirst({
					where: {
						id: data.parentId,
						...visible(u),
						scope: data.scope,
						kind: { not: "proposal" },
					},
				}),
			);
		if (id) {
			const row = await tx.item.findFirst({ where: { id, ...visible(u) } });
			ensure(
				row &&
					(row.scope === "shared" || row.author === u.id) &&
					row.scope === data.scope &&
					row.kind === data.kind &&
					row.parentId === data.parentId,
			);
			ensure(row.version === version, 409, "conflict");
		}
		const item = id
			? await tx.item.update({
					where: { id, version },
					data: { ...change, version: { increment: 1 } },
				})
			: await tx.item.create({ data: { ...change, author: u.id } });
		if (repeat) {
			ensure(
				!id &&
					["event", "task", "request"].includes(item.kind) &&
					item.start &&
					item.state === "open",
				400,
				"invalid",
			);
			const step = (repeat.frequency === "weekly" ? 7 : 1) * 86400000;
			const first = +item.start;
			const last = item.end ? +item.end : null;
			await tx.item.createMany({
				data: Array.from({ length: repeat.count - 1 }, (_, i) => ({
					...change,
					author: u.id,
					start: new Date(first + step * (i + 1)),
					end: last ? new Date(last + step * (i + 1)) : null,
					zone: "Asia/Dubai",
					meta: { series: item.id, occurrence: i + 2, ...repeat },
				})),
			});
			await tx.item.update({
				where: { id: item.id },
				data: { meta: { series: item.id, occurrence: 1, ...repeat } },
			});
		}
		await tx.audit.create({
			data: {
				action: id ? "edit" : "create",
				userId: u.id,
				target: item.id,
				request,
			},
		});
		if (id && item.kind === "event")
			await tx.alert.deleteMany({ where: { itemId: id, type: "24h" } });
		await alert(tx, item, u.id);
		return item.id;
	});
	const audience = await db.item.findUnique({
		where: { id: result },
		select: { viewerId: true },
	});
	changes.emit(
		"changed",
		data.scope === "shared" || audience?.viewerId ? undefined : u.id,
	);
	res.json({ id: result });
});
records.post("/grant/:id", async (req, res) => {
	const u = actor(res);
	const id = z.uuid().parse(req.params.id);
	const { version, allow } = z
		.object({ version: z.number().int().positive(), allow: z.boolean() })
		.strict()
		.parse(req.body);
	await db.$transaction(async (tx) => {
		const other = await tx.user.findFirst({ where: { id: { not: u.id } } });
		ensure(other, 409, "missing");
		const row = await tx.item.findFirst({
			where: {
				id,
				author: u.id,
				previousState: null,
				scope: { in: ["confidential", "private", "internal"] },
			},
		});
		ensure(row);
		ensure(row.version === version, 409, "conflict");
		await tx.item.update({
			where: { id, version },
			data: { viewerId: allow ? other.id : null, version: { increment: 1 } },
		});
		if (!allow)
			await tx.alert.deleteMany({ where: { userId: other.id, itemId: id } });
		await tx.audit.create({
			data: {
				userId: u.id,
				action: allow ? "grant" : "revoke",
				target: id,
				request: z.uuid().parse(req.get("Idempotency-Key")),
			},
		});
	});
	changes.emit("changed");
	res.json({ ok: true });
});
records.get("/alerts", async (_req, res) => {
	const u = actor(res);
	res.json(
		await db.alert.findMany({
			where: { userId: u.id, item: visible(u) },
			orderBy: { created: "desc" },
			take: 50,
			include: { item: { select: { title: true } } },
		}),
	);
});
records.post("/alerts/:id", async (req, res) => {
	await db.alert.updateMany({
		where: { userId: actor(res).id, id: z.uuid().parse(req.params.id) },
		data: { read: true },
	});
	res.json({ ok: true });
});
