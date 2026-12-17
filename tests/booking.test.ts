import { test, expect } from "vitest";
import { once } from "node:events";
import { randomBytes, randomUUID } from "node:crypto";
import { hash } from "../apps/api/src/auth.ts";
import { app } from "../apps/api/src/app.ts";
import { db } from "../apps/api/src/db.ts";
import { free } from "../apps/api/src/booking.ts";
import { midnight } from "../packages/shared/day.ts";

test("public booking shows only free times, holds the slot, and becomes a meeting on approval", async () => {
	const server = app.listen(0, "127.0.0.1");
	const tag = randomUUID();
	try {
		await once(server, "listening");
		const base =
			"http://127.0.0.1:" +
			(server.address() as { port: number }).port +
			"/api/v1/";
		const token = randomBytes(16).toString("hex");
		const [admin, owner] = await Promise.all(
			(["admin", "owner"] as const).map((role) =>
				db.user.upsert({
					where: { role },
					create: { role, name: role, email: role + "@example.test" },
					update: {},
				}),
			),
		);
		await db.user.update({ where: { id: owner.id }, data: { booking: token } });
		expect((await fetch(base + "book/" + "0".repeat(32))).status).toBe(404);
		const page = async () =>
			(await (await fetch(base + "book/" + token)).json()) as {
				name: string;
				slots: string[];
			};
		const first = await page();
		expect(first.name).toBe(owner.name);
		expect(first.slots.length).toBeGreaterThan(0);
		// a private meeting removes its slot without revealing anything about it
		const [hidden, wanted] = first.slots;
		await db.item.create({
			data: {
				author: owner.id,
				kind: "event",
				scope: "private",
				title: "Secret " + tag,
				body: "",
				search: tag,
				start: hidden,
				end: new Date(Date.parse(hidden) + 1800000),
			},
		});
		const second = await page();
		expect(second.slots).not.toContain(hidden);
		expect(JSON.stringify(second)).not.toContain(tag);
		const book = (start: string) =>
			fetch(base + "book/" + token, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					name: "Visitor " + tag,
					phone: "+971 50 123 4567",
					note: "Partnership",
					start,
				}),
			});
		// a landline is refused: bookings take mobile numbers only
		const landline = await fetch(base + "book/" + token, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				name: "Visitor " + tag,
				phone: "+971 4 123 4567",
				start: wanted,
			}),
		});
		expect(landline.status).toBe(400);
		expect((await book(wanted)).status).toBe(200);
		expect((await page()).slots).not.toContain(wanted);
		expect((await book(wanted)).status).toBe(409);
		// two visitors at the same moment: exactly one gets the slot
		const race = first.slots[2];
		const both = await Promise.all([
			fetch(base + "book/" + token, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					name: "\u202eRacer " + tag,
					phone: "+971500000000",
					start: race,
				}),
			}),
			book(race),
		]);
		expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
		const racer = await db.item.findFirst({
			where: { kind: "request", start: race, search: { contains: tag } },
		});
		expect(racer?.title).not.toContain("\u202e");
		const request = await db.item.findFirstOrThrow({
			where: { kind: "request", title: "Booking · Visitor " + tag },
		});
		expect([request.scope, request.state]).toEqual(["shared", "open"]);
		const key = randomUUID();
		await db.session.create({
			data: {
				userId: admin.id,
				hash: hash(key),
				expires: new Date(Date.now() + 60000),
			},
		});
		const approve = await fetch(base + "bookings/" + request.id + "/approve", {
			method: "POST",
			headers: {
				cookie: "__Host-session=" + key,
				origin: process.env.BASE_URL!,
				"x-workspace": "1",
				"Idempotency-Key": randomUUID(),
			},
		});
		expect(approve.status).toBe(200);
		const meeting = await db.item.findFirstOrThrow({
			where: { parentId: request.id, kind: "event" },
		});
		expect(meeting.start?.toISOString()).toBe(wanted);
		expect(
			(await db.item.findUniqueOrThrow({ where: { id: request.id } })).state,
		).toBe("accepted");
		// turning the link off makes the old QR useless
		await db.user.update({ where: { id: owner.id }, data: { booking: null } });
		expect((await fetch(base + "book/" + token)).status).toBe(404);
	} finally {
		const items = await db.item.findMany({
			where: { search: { contains: tag } },
			select: { id: true },
		});
		const ids = items.map((i) => i.id);
		const children = await db.item.findMany({
			where: { parentId: { in: ids } },
			select: { id: true },
		});
		const all = [...ids, ...children.map((c) => c.id)];
		await db.alert.deleteMany({ where: { itemId: { in: all } } });
		await db.item.deleteMany({ where: { parentId: { in: ids } } });
		await db.item.deleteMany({ where: { id: { in: ids } } });
		server.close();
	}
});
test("free times are Sunday to Thursday, 9 to 5, starting today", async () => {
	// Monday 2037-03-02 at 02:00 in Dubai, a date no other test uses
	const now = Date.parse("2037-03-01T22:00:00Z");
	const slots = await free("Asia/Dubai", now);
	const nine = Date.parse(midnight("2037-03-02", "Asia/Dubai")) + 9 * 3600000;
	expect(slots[0]).toBe(new Date(nine).toISOString());
	expect(slots[15]).toBe(new Date(nine + 15 * 1800000).toISOString());
	// Friday and Saturday are skipped: Thursday 4:30 PM is followed by Sunday 9:00 AM
	const thursday = slots.indexOf(
		new Date(nine + 3 * 86400000 + 15 * 1800000).toISOString(),
	);
	expect(slots[thursday + 1]).toBe(new Date(nine + 6 * 86400000).toISOString());
});
