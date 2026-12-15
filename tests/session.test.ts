import { test, expect } from "vitest";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { hash } from "../apps/api/src/auth.ts";
import { app } from "../apps/api/src/app.ts";
import { db } from "../apps/api/src/db.ts";

test("using the app renews the session instead of signing out", async () => {
	const server = app.listen(0, "127.0.0.1");
	try {
		await once(server, "listening");
		const url =
			"http://127.0.0.1:" +
			(server.address() as { port: number }).port +
			"/api/v1/me";
		const user = await db.user.upsert({
			where: { role: "admin" },
			create: { role: "admin", name: "admin", email: "admin@example.test" },
			update: {},
		});
		const key = randomUUID();
		await db.session.create({
			data: {
				userId: user.id,
				hash: hash(key),
				expires: new Date(Date.now() + 60000),
			},
		});
		const res = await fetch(url, {
			headers: { cookie: "__Host-session=" + key },
		});
		expect(res.status).toBe(200);
		expect(res.headers.get("set-cookie")).toContain("__Host-session=" + key);
		const s = await db.session.findUniqueOrThrow({
			where: { hash: hash(key) },
		});
		expect(s.expires.getTime()).toBeGreaterThan(Date.now() + 29 * 24 * 3600000);
		// A fresh session is not rewritten on every request.
		const again = await fetch(url, {
			headers: { cookie: "__Host-session=" + key },
		});
		expect(again.headers.get("set-cookie")).toBeNull();
	} finally {
		server.close();
	}
});
