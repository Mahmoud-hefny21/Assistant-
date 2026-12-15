import { test, expect } from "vitest";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { hash } from "../apps/api/src/auth.ts";
import { app } from "../apps/api/src/app.ts";
import { db } from "../apps/api/src/db.ts";

test("sign out everywhere ends only the caller's sessions and is audited", async () => {
	const server = app.listen(0, "127.0.0.1");
	try {
		await once(server, "listening");
		const base =
			"http://127.0.0.1:" +
			(server.address() as { port: number }).port +
			"/api/v1/";
		const [admin, owner] = await Promise.all(
			(["admin", "owner"] as const).map((role) =>
				db.user.upsert({
					where: { role },
					create: { role, name: role, email: role + "@example.test" },
					update: {},
				}),
			),
		);
		const keys = [randomUUID(), randomUUID(), randomUUID()];
		const expires = new Date(Date.now() + 60000);
		await db.session.createMany({
			data: [
				{ userId: admin.id, hash: hash(keys[0]), expires },
				{ userId: admin.id, hash: hash(keys[1]), expires },
				{ userId: owner.id, hash: hash(keys[2]), expires },
			],
		});
		const res = await fetch(base + "logout", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				cookie: "__Host-session=" + keys[0],
				origin: process.env.BASE_URL!,
				"x-workspace": "1",
				"Idempotency-Key": randomUUID(),
			},
			body: JSON.stringify({ all: true }),
		});
		expect(res.status).toBe(200);
		const left = await db.session.findMany({
			where: { hash: { in: keys.map(hash) } },
		});
		expect(left.map((s) => s.userId)).toEqual([owner.id]);
		expect(
			await db.audit.count({
				where: { userId: admin.id, action: "end_sessions", target: "self" },
			}),
		).toBe(1);
	} finally {
		server.close();
	}
});
