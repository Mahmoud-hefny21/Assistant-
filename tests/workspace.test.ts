import { test, expect } from "vitest";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { hash } from "../apps/api/src/auth.ts";
import { app } from "../apps/api/src/app.ts";
import { db } from "../apps/api/src/db.ts";
import { initial } from "../packages/shared/settings.ts";
test("setup persists, rejects stale changes, role violations and CSRF", async () => {
	const server = app.listen(0, "127.0.0.1");
	try {
		await once(server, "listening");
		const base =
			"http://127.0.0.1:" +
			(server.address() as { port: number }).port +
			"/api/v1/";
		const admin = await db.user.upsert({
			where: { role: "admin" },
			create: { role: "admin", name: "Test", email: "admin@example.test" },
			update: {},
		});
		const key = randomUUID();
		await db.session.create({
			data: {
				userId: admin.id,
				hash: hash(key),
				expires: new Date(Date.now() + 60000),
			},
		});
		const headers = {
			"Content-Type": "application/json",
			cookie: "__Host-session=" + key,
			origin: process.env.BASE_URL!,
			"x-workspace": "1",
		};
		const body = JSON.stringify({
			version: 0,
			data: {
				...initial,
				company: "Fixture",
				ownerEmail: "owner@example.test",
			},
		});
		const save = () => fetch(base + "setup", { method: "PUT", headers, body });
		expect((await fetch(base + "me")).status).toBe(401);
		expect((await save()).status).toBe(200);
		expect((await save()).status).toBe(409);
		const owner = await db.user.findUniqueOrThrow({ where: { role: "owner" } });
		await db.session.update({
			where: { hash: hash(key) },
			data: { userId: owner.id },
		});
		expect((await save()).status).toBe(403);
		const me = await (await fetch(base + "me", { headers })).json();
		expect(me.company).toBe("Fixture");
		expect(me.config).toBeUndefined();
		headers.origin = "https://third.invalid";
		expect(
			(
				await fetch(base + "profile", {
					method: "PUT",
					headers,
					body: JSON.stringify(initial.owner),
				})
			).status,
		).toBe(403);
	} finally {
		server.close();
	}
});
