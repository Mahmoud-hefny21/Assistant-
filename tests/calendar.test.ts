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
