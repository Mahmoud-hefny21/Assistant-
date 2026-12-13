import { test, expect } from "vitest";
import { randomBytes } from "node:crypto";
import { seal, unseal } from "../apps/api/src/vault.ts";
import { messageText, ingestEvent } from "../apps/api/src/google.ts";
import { db } from "../apps/api/src/db.ts";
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
