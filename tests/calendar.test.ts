import { db } from "../apps/api/src/db.ts";
import { expect, test } from "vitest";
test("concurrent events exclude overlap but allow touching intervals and cancellation", async () => {
	const user = await db.user.upsert({
		where: { role: "admin" },
		update: {},
		create: { name: "Test", role: "admin", email: "admin@example.test" },
	});
	const slot = (hour: number) =>
		db.item.create({
			data: {
				author: user.id,
				kind: "event",
				title: "Test",
				scope: "internal",
				body: "",
				search: "",
				start: new Date(Date.UTC(2030, 0, 1, hour)),
				end: new Date(Date.UTC(2030, 0, 1, hour + 1)),
			},
		});
	const results = await Promise.allSettled([slot(9), slot(9)]);
	expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
	await slot(10);
	await db.item.updateMany({
		where: { kind: "event", title: "Test", author: user.id },
		data: { state: "cancelled" },
	});
	await slot(9);
	await db.item.deleteMany({
		where: { kind: "event", title: "Test", author: user.id },
	});
});
import { midnight } from "../packages/shared/day.ts";
import { test as checkDay, expect as check } from "vitest";
checkDay("company midnight independent of client clock and DST", () => {
	check(midnight("2026-12-15", "Asia/Dubai")).toBe("2026-12-14T20:00:00.000Z");
	check(
		Date.parse(midnight("2026-03-09", "America/New_York")) -
			Date.parse(midnight("2026-03-08", "America/New_York")),
	).toBe(23 * 3600000);
});
