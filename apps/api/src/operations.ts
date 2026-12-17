import { Router } from "express";
import { z } from "zod";
import { db } from "./db.ts";
import { actor, ensure } from "./auth.ts";
import { visible } from "./records.ts";
import { changes } from "./live.ts";
import { initial, setup } from "../../../packages/shared/settings.ts";

export const operations = Router();
operations.get("/operations", async (_req, res) => {
	const u = actor(res);
	ensure(u.role === "admin");
	const since = new Date();
	since.setUTCHours(0, 0, 0, 0);
	const [
		owner,
		config,
		accounts,
		usage,
		devices,
		access,
		history,
		uncertain,
		pending,
		files,
	] = await Promise.all([
		db.user.findUnique({
			where: { role: "owner" },
			select: {
				subject: true,
				_count: {
					select: { sessions: { where: { expires: { gt: new Date() } } } },
				},
			},
		}),
		db.setup.findUnique({ where: { id: 1 } }),
		db.account.findMany({
			select: {
				id: true,
				status: true,
				provider: true,
				synced: true,
				userId: true,
			},
			orderBy: { provider: "asc" },
		}),
		db.analysis.groupBy({
			by: ["state"],
			where: { created: { gte: since } },
			_sum: { tokens: true },
			_count: true,
		}),
		db.device.count(),
		db.item.findMany({
			where: { author: u.id, viewerId: { not: null }, previousState: null },
			select: { id: true, title: true, version: true },
			take: 50,
			orderBy: { updated: "desc" },
		}),
		// shortcut: reads 150 and keeps the visible 50, page by cursor if hidden rows crowd them out.
		db.audit.findMany({
			select: {
				id: true,
				action: true,
				created: true,
				target: true,
				userId: true,
				user: { select: { name: true, role: true } },
			},
			orderBy: [{ created: "desc" }, { id: "desc" }],
			take: 150,
		}),
		db.delivery.findMany({
			where: {
				account: { userId: u.id },
				item: visible(u),
				state: { in: ["unknown", "running"] },
			},
			select: { itemId: true, state: true },
			take: 30,
		}),
		db.item.count({
			where: { scope: "review", kind: "proposal", state: "pending" },
		}),
		db.revision.aggregate({
			_sum: { bytes: true },
			where: { item: visible(u) },
		}),
	]);
	const ids = history
		.map((h) => h.target)
		.filter((id) => z.uuid().safeParse(id).success);
	const records = await db.item.findMany({
		where: { ...visible(u), id: { in: ids } },
		select: { id: true, title: true },
	});
	const titles = new Map(records.map((r) => [r.id, r.title]));
	const settings = config ? setup.parse(config.data) : initial;
	const env = process.env;
	res.json({
		background: await db.runner.findUnique({
			where: { key: "background" },
			select: { finished: true, result: true, until: true },
		}),
		owner: !owner ? "missing" : owner.subject ? "linked" : "invited",
		sessions: owner?._count.sessions ?? 0,
		review: pending,
		access,
		uncertain,
		devices,
		fileBytes: files._sum.bytes ?? 0,
		accounts: accounts.map(({ userId, id, ...a }) => ({
			...a,
			mine: userId === u.id,
			id: userId === u.id ? id : undefined,
		})),
		history: history
			// Others' entries only when their record is visible here, so private work never shows, not even as a count.
			.filter(
				(h) =>
					h.userId === u.id ||
					titles.has(h.target) ||
					([
						"login",
						"logout",
						"end_sessions",
						"profile",
						"setup",
						"booking_link",
						"booking_off",
					].includes(h.action) &&
						!z.uuid().safeParse(h.target).success),
			)
			.slice(0, 50)
			.map(({ target, userId, user, ...event }) => ({
				...event,
				by: userId === u.id ? "me" : user.role,
				name: user.name,
				self: target === "self",
				item: titles.has(target)
					? { id: target, title: titles.get(target) }
					: undefined,
				synthetic: event.action === "analysis_failed" && target === "fixture",
			})),
		ai: {
			limit: settings.daily,
			model: settings.model,
			paused: settings.paused,
			privacy: env.GEMINI_PRIVACY_APPROVED === "yes",
			free: env.GEMINI_FREE_PROJECT_VERIFIED === "yes",
			key: !!env.GEMINI_API_KEY,
			requests: usage.reduce((n, r) => n + r._count, 0),
			tokens: usage.reduce((n, r) => n + (r._sum.tokens ?? 0), 0),
			failed: usage.find((r) => r.state === "failed")?._count ?? 0,
			processing: usage.find((r) => r.state === "processing")?._count ?? 0,
		},
		google: !!(
			env.GOOGLE_CLIENT_ID &&
			env.GOOGLE_CLIENT_SECRET &&
			Buffer.from(env.ENCRYPTION_KEY ?? "", "base64").length === 32
		),
		push:
			z.uuidv4().safeParse(env.ONESIGNAL_APP_ID).success &&
			env.ONESIGNAL_API_KEY
				? env.PUSH_APPROVED === "yes"
					? "enabled"
					: "paused"
				: "missing",
		cloud: !!env.CLOUDINARY_URL?.startsWith("cloudinary://"),
		meta: env.META_APPROVED === "yes",
	});
});
operations.post("/operations/end-sessions", async (req, res) => {
	const u = actor(res);
	ensure(u.role === "admin");
	const { id } = z
		.object({ id: z.uuid(), confirm: z.literal("end") })
		.strict()
		.parse(req.body);
	await db.$transaction(async (tx) => {
		ensure(
			await tx.user.findFirst({ where: { id, role: "owner" } }),
			404,
			"missing",
		);
		await tx.session.deleteMany({ where: { userId: id } });
		await tx.audit.create({
			data: {
				userId: u.id,
				request: res.get("X-Request-ID")!,
				target: "owner",
				action: "end_sessions",
			},
		});
	});
	changes.emit("changed", id);
	res.json({ ok: true });
});
