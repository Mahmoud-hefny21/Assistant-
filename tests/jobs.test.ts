import { test, expect } from "vitest";
import { db } from "../apps/api/src/db.ts";
import { startJobs, remind } from "../apps/api/src/jobs.ts";
import { io } from "socket.io-client";
import { createServer } from "node:http";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { hash } from "../apps/api/src/auth.ts";
import { changes, realtime } from "../apps/api/src/live.ts";
test("pg-boss initializes, reminders deduplicate, scoped socket rechecks revocation", async () => {
	const jobs = await startJobs();
	await jobs.stop();
	const user = await db.user.upsert({
		where: { role: "admin" },
		update: {},
		create: { role: "admin", name: "Test", email: "admin@example.test" },
	});
	const item = await db.item.create({
		data: {
			title: "Synthetic",
			body: "",
			search: "",
			author: user.id,
			kind: "event",
			scope: "internal",
			start: new Date("2040-04-02T12:00Z"),
			end: new Date("2040-04-02T13:00Z"),
		},
	});
	for (const hour of [11, 12, 13]) {
		await remind(new Date(Date.UTC(2040, 3, 1, hour)));
		expect(await db.alert.count({ where: { itemId: item.id } })).toBe(
			hour === 11 ? 0 : 1,
		);
	}
	await db.alert.deleteMany({ where: { itemId: item.id } });
	await db.item.delete({ where: { id: item.id } });
	const key = randomUUID();
	await db.session.create({
		data: {
			hash: hash(key),
			userId: user.id,
			expires: new Date(Date.now() + 60000),
		},
	});
	const server = createServer();
	const sockets = realtime(server);
	server.listen(0, "127.0.0.1");
	await once(server, "listening");
	const socket = io(
		"http://127.0.0.1:" + (server.address() as { port: number }).port,
		{
			transports: ["websocket"],
			extraHeaders: {
				Origin: process.env.BASE_URL!,
				Cookie: "__Host-session=" + key,
			},
		},
	);
	try {
		await new Promise<void>((resolve) =>
			socket.once("connect", () => resolve()),
		);
		const event = new Promise<void>((resolve) =>
			socket.once("changed", () => resolve()),
		);
		changes.emit("changed", user.id);
		await event;
		await db.session.delete({ where: { hash: hash(key) } });
		const closed = new Promise<void>((resolve) =>
			socket.once("disconnect", () => resolve()),
		);
		changes.emit("changed", user.id);
		await closed;
	} finally {
		socket.close();
		await sockets.close();
	}
}, 20000);
