import { test, expect } from "vitest";
import { db } from "../apps/api/src/db.ts";
import { randomUUID } from "node:crypto";
import { deliver, mime } from "../apps/api/src/send.ts";
test("explicit confirmation and no retry after unknown outcome", async () => {
	expect(() =>
		mime("a@example.test\r\nBcc:other@example.test", "Subject", "body"),
	).toThrow();
	const u = await db.user.upsert({
		where: { role: "admin" },
		update: {},
		create: { role: "admin", email: "admin@example.test", name: "Test" },
	});
	const a = await db.account.create({
		data: {
			userId: u.id,
			address: u.email,
			provider: "send",
			secret: "fixture",
			status: "authorized",
		},
	});
	const item = await db.item.create({
		data: {
			kind: "draft",
			scope: "internal",
			title: "Test",
			body: "Hello",
			search: "hello",
			author: u.id,
		},
	});
	const d = {
		id: item.id,
		account: a.id,
		version: 1,
		to: "recipient@example.test",
	};
	let calls = 0;
	const provider = async () => {
		calls++;
		throw Error("timeout");
	};
	await expect(deliver(u, d, randomUUID(), provider)).rejects.toThrow();
	expect(calls).toBe(0);
	for (let n = 0; n < 2; n++)
		await expect(
			deliver(u, { ...d, confirm: "send" }, randomUUID(), provider),
		).rejects.toThrow("reconcile");
	expect(calls).toBe(1);
});
