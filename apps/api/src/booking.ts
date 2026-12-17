import { json, Router } from "express";
import { rateLimit } from "express-rate-limit";
import { parsePhoneNumberFromString } from "libphonenumber-js/mobile";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "./db.ts";
import { actor, ensure, Failure, guard } from "./auth.ts";
import { alert, visible } from "./records.ts";
import { changes } from "./live.ts";
import { midnight } from "../../../packages/shared/day.ts";
import { normalize } from "../../../packages/shared/records.ts";
import { initial, setup } from "../../../packages/shared/settings.ts";

export const booking = Router();
const slot = 30 * 60000,
	day = 86400000;

async function config() {
	const row = await db.setup.findUnique({ where: { id: 1 } });
	return row ? setup.parse(row.data) : initial;
}
async function owner(token: string) {
	ensure(/^[a-f0-9]{32}$/.test(token), 404, "missing");
	const u = await db.user.findUnique({ where: { booking: token } });
	ensure(u?.role === "owner", 404, "missing");
	return u;
}
// Free 30-minute slots, Sunday to Thursday 9:00-17:00 company time, next 14 days, at least an hour ahead.
// Busy times are read like the calendar's busy view: start and end only, and only free times leave the server.
export async function free(
	zone: string,
	now = Date.now(),
	client: Pick<typeof db, "item"> = db,
) {
	const today = new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(
		now,
	);
	const starts: number[] = [];
	for (let i = 0; i < 14; i++) {
		const date = new Date(Date.parse(today + "T00:00:00Z") + i * day)
			.toISOString()
			.slice(0, 10);
		if (new Date(date + "T00:00:00Z").getUTCDay() > 4) continue;
		const open = Date.parse(midnight(date, zone)) + 9 * 3600000;
		for (let k = 0; k < 16; k++) starts.push(open + k * slot);
	}
	const ahead = starts.filter((s) => s >= now + 3600000);
	if (!ahead.length) return [];
	const busy = await client.item.findMany({
		where: {
			previousState: null,
			start: { lt: new Date(ahead.at(-1)! + slot) },
			end: { gt: new Date(ahead[0]) },
			OR: [
				{ kind: "event", state: { notIn: ["cancelled", "conflict"] } },
				// a pending booking holds its slot until it is approved or declined
				{
					kind: "request",
					state: "open",
					meta: { path: ["booking"], equals: "1" },
				},
			],
		},
		select: { start: true, end: true },
	});
	return ahead
		.filter((s) => !busy.some((b) => +b.start! < s + slot && +b.end! > s))
		.map((s) => new Date(s).toISOString());
}

booking.get("/book/:token", async (req, res) => {
	const u = await owner(req.params.token);
	const c = await config();
	res.json({
		name: u.name,
		company: c.company,
		zone: c.timezone,
		slots: await free(c.timezone),
	});
});
booking.post(
	"/book/:token",
	rateLimit({
		limit: 5,
		windowMs: 3600000,
		handler: () => {
			throw new Failure(429, "limit");
		},
	}),
	json({ limit: "4kb" }),
	async (req, res) => {
		const u = await owner(req.params.token);
		const d = z
			.object({
				name: z
					.string()
					.transform((v) => v.replace(/\p{C}/gu, "").trim())
					.pipe(z.string().min(2).max(80)),
				phone: z
					.string()
					.trim()
					.regex(/^\+?[0-9 ()-]{7,20}$/)
					.refine((v) => parsePhoneNumberFromString(v)?.isValid()),
				topic: z
					.string()
					.transform((v) => v.replace(/\p{C}/gu, "").trim())
					.pipe(z.string().max(120))
					.default(""),
				note: z
					.string()
					.transform((v) => v.replace(/(?!\n)\p{C}/gu, "").trim())
					.pipe(z.string().max(500))
					.default(""),
				start: z.iso.datetime(),
			})
			.strict()
			.parse(req.body);
		const c = await config();
		const title = "Booking · " + d.name;
		const body = [d.phone, d.topic ? "Topic: " + d.topic : "", d.note]
			.filter(Boolean)
			.join("\n\n");
		await db.$transaction(async (tx) => {
			// one booking at a time, so two visitors can't take the same slot or overshoot the cap
			await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('booking'))`;
			ensure(
				(await free(c.timezone, Date.now(), tx)).includes(d.start),
				409,
				"taken",
			);
			// a public form: cap open requests so a flood can't bury the real ones
			ensure(
				(await tx.item.count({
					where: {
						kind: "request",
						state: "open",
						meta: { path: ["booking"], equals: "1" },
					},
				})) < 50,
				429,
				"limit",
			);
			const item = await tx.item.create({
				data: {
					author: u.id,
					assignee: u.id,
					kind: "request",
					scope: "shared",
					state: "open",
					title,
					body,
					search: normalize(title + " " + body),
					start: d.start,
					end: new Date(Date.parse(d.start) + slot),
					meta: {
						booking: "1",
						phone: d.phone,
						sender: d.name,
						...(d.topic ? { topic: d.topic } : {}),
					},
				},
			});
			// nobody signed in made this, so every user who can see it gets an alert
			await alert(tx, item, "00000000-0000-0000-0000-000000000000");
		});
		changes.emit("changed");
		res.json({ ok: true });
	},
);

booking.get("/booking-link", guard, async (_req, res) => {
	const u = await db.user.findUnique({ where: { role: "owner" } });
	res.json({ token: u?.booking ?? null });
});
booking.post(
	"/booking-link",
	guard,
	json({ limit: "1kb" }),
	async (req, res) => {
		const { on } = z.object({ on: z.boolean() }).strict().parse(req.body);
		const u = await db.user.findUnique({ where: { role: "owner" } });
		ensure(u, 404, "missing");
		// a new token cancels the old link and QR
		const token = on ? randomBytes(16).toString("hex") : null;
		await db.$transaction([
			db.user.update({ where: { id: u.id }, data: { booking: token } }),
			db.audit.create({
				data: {
					userId: actor(res).id,
					request: res.get("X-Request-ID")!,
					target: "company",
					action: on ? "booking_link" : "booking_off",
				},
			}),
		]);
		res.json({ token });
	},
);
booking.post("/bookings/:id/approve", guard, async (req, res) => {
	const u = actor(res);
	const id = z.uuid().parse(req.params.id);
	await db.$transaction(async (tx) => {
		const r = await tx.item.findFirst({
			where: {
				...visible(u),
				id,
				kind: "request",
				state: "open",
				meta: { path: ["booking"], equals: "1" },
			},
		});
		ensure(r, 404, "missing");
		await tx.item.update({
			where: { id, version: r.version },
			data: { state: "accepted", version: { increment: 1 } },
		});
		// the meeting joins the single calendar; an overlap fails here as a 409
		const event = await tx.item.create({
			data: {
				author: r.author,
				kind: "event",
				scope: "shared",
				state: "open",
				parentId: r.id,
				title: r.title,
				body: r.body,
				search: r.search,
				start: r.start,
				end: r.end,
			},
		});
		await tx.audit.create({
			data: {
				userId: u.id,
				request: res.get("X-Request-ID")!,
				target: event.id,
				action: "booking_approved",
			},
		});
		await alert(tx, event, u.id);
	});
	changes.emit("changed");
	res.json({ ok: true });
});
