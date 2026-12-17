import { test, expect, vi } from "vitest";
import { OAuth2Client } from "google-auth-library";
import { randomBytes } from "node:crypto";
import { seal, unseal } from "../apps/api/src/vault.ts";
import { messageText, ingestEvent, pushEvent } from "../apps/api/src/google.ts";
import { db } from "../apps/api/src/db.ts";
import { wholeDays } from "../packages/shared/day.ts";
import { initial, setup } from "../packages/shared/settings.ts";
test("credentials bound to grant, nested plain text preserved", () => {
	process.env.ENCRYPTION_KEY = randomBytes(32).toString("base64");
	const value = seal("synthetic", "owner");
	expect(unseal(value, "owner")).toBe("synthetic");
	expect(() => unseal(value, "admin")).toThrow();
	expect(
		messageText({
			parts: [
				{
					mimeType: "text/plain",
					body: { data: Buffer.from("موعد").toString("base64url") },
				},
			],
		}),
	).toBe("موعد");
});
test("external events deduplicate, retain conflicts and cancel", async () => {
	const u = await db.user.upsert({
		where: { role: "admin" },
		update: {},
		create: { name: "Test", role: "admin", email: "admin@example.test" },
	});
	const a = await db.account.create({
		data: {
			userId: u.id,
			address: u.email,
			provider: "calendar",
			status: "fixture",
			secret: "",
		},
	});
	const event = {
		id: "a",
		summary: "Review",
		status: "confirmed",
		updated: "2032-01-01T00:00:00Z",
		start: { dateTime: "2032-02-01T12:00:00Z" },
		end: { dateTime: "2032-02-01T13:00:00Z" },
	};
	await ingestEvent(a, u, event);
	await ingestEvent(a, u, event);
	await ingestEvent(a, u, { ...event, id: "b" });
	const where = { accountId: a.id };
	expect(await db.item.count({ where })).toBe(2);
	expect(await db.item.count({ where: { ...where, state: "conflict" } })).toBe(
		1,
	);
	await ingestEvent(a, u, {
		...event,
		status: "cancelled",
		updated: "2032-01-02T00:00:00Z",
	});
	expect(await db.item.count({ where: { ...where, state: "cancelled" } })).toBe(
		1,
	);
	await db.item.deleteMany({ where });
});
test("all-day events sit beside meetings and repeating meetings arrive as instances", async () => {
	const u = await db.user.upsert({
		where: { role: "admin" },
		update: {},
		create: { name: "Test", role: "admin", email: "admin@example.test" },
	});
	const a = await db.account.create({
		data: {
			userId: u.id,
			address: "all-day@example.test",
			provider: "calendar",
			status: "fixture",
			secret: "",
		},
	});
	const where = { accountId: a.id };
	try {
		const row = await db.setup.findUnique({ where: { id: 1 } });
		const zone = (row ? setup.parse(row.data) : initial).timezone;
		await ingestEvent(a, u, {
			id: "holiday",
			summary: "Holiday",
			status: "confirmed",
			updated: "2033-01-01T00:00:00Z",
			start: { date: "2033-03-01" },
			end: { date: "2033-03-02" },
		});
		// Google expands repeating meetings into instances (singleEvents=true).
		const instance = {
			id: "weekly_20330301T090000Z",
			recurringEventId: "weekly",
			summary: "Weekly sync",
			status: "confirmed",
			updated: "2033-01-01T00:00:00Z",
			start: { dateTime: "2033-03-01T09:00:00Z" },
			end: { dateTime: "2033-03-01T10:00:00Z" },
		};
		await ingestEvent(a, u, instance);
		const rows = await db.item.findMany({ where, orderBy: { title: "asc" } });
		expect(rows.map((r) => [r.title, r.kind, r.state])).toEqual([
			["Holiday", "event", "open"],
			["Weekly sync", "event", "open"],
		]);
		const holiday = rows[0];
		expect((holiday.meta as { allDay?: string }).allDay).toBe("1");
		expect(+holiday.end! - +holiday.start!).toBe(86400000);
		expect(
			wholeDays(holiday.start!.toISOString(), holiday.end!.toISOString(), zone),
		).toBe(true);
	} finally {
		await db.item.deleteMany({ where });
		await db.account.delete({ where: { id: a.id } });
	}
});
test("approved meetings go to Google Calendar once and are not imported back", async () => {
	process.env.ENCRYPTION_KEY = randomBytes(32).toString("base64");
	vi.stubEnv("GOOGLE_CLIENT_ID", "id");
	vi.stubEnv("GOOGLE_CLIENT_SECRET", "secret");
	const u = await db.user.upsert({
		where: { role: "admin" },
		update: {},
		create: { name: "Test", role: "admin", email: "admin@example.test" },
	});
	const address = "push@example.test";
	const a = await db.account.create({
		data: {
			userId: u.id,
			address,
			provider: "calendar",
			status: "fixture",
			secret: seal("refresh", [u.id, "calendar", address].join(":")),
		},
	});
	const send = vi.spyOn(OAuth2Client.prototype, "request");
	const item = {
		id: "0b6f7c1e-1111-4222-8333-944455556666",
		title: "Quiz",
		body: "",
		start: new Date("2034-01-01T07:00:00Z"),
		end: new Date("2034-01-01T08:00:00Z"),
	};
	try {
		send.mockResolvedValueOnce({} as never);
		expect(await pushEvent(item)).toBe("added");
		expect(send.mock.calls[0]![0]).toMatchObject({
			method: "POST",
			data: { id: "0b6f7c1e111142228333944455556666", summary: "Quiz" },
		});
		send.mockRejectedValueOnce({ response: { status: 409 } });
		expect(await pushEvent(item)).toBe("added");
		send.mockRejectedValueOnce({ response: { status: 403 } });
		expect(await pushEvent(item)).toBe("failed");
		await ingestEvent(a, u, {
			id: "mine",
			status: "confirmed",
			updated: "2034-01-01T00:00:00Z",
			start: { dateTime: item.start.toISOString() },
			end: { dateTime: item.end.toISOString() },
			extendedProperties: { private: { assistant: item.id } },
		});
		expect(await db.item.count({ where: { accountId: a.id } })).toBe(0);
	} finally {
		send.mockRestore();
		vi.unstubAllEnvs();
		await db.account.delete({ where: { id: a.id } });
	}
});
