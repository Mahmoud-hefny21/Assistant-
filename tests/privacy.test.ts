import { test, expect } from "vitest";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { hash } from "../apps/api/src/auth.ts";
import { app } from "../apps/api/src/app.ts";
import { db } from "../apps/api/src/db.ts";
test("busy masking, private search, idempotency, conflict, stale versions and alerts", async () => {
	const server = app.listen(0, "127.0.0.1");
	try {
		await once(server, "listening");
		const base =
			"http://127.0.0.1:" +
			(server.address() as { port: number }).port +
			"/api/v1/";
		async function login(role: "admin" | "owner") {
			const user = await db.user.upsert({
				where: { role },
				create: { role, email: role + "@example.test", name: role },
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
			return (path: string, data?: unknown, id = randomUUID()) =>
				fetch(base + path, {
					headers: {
						cookie: "__Host-session=" + key,
						origin: process.env.BASE_URL!,
						"X-Workspace": "1",
						"Content-Type": "application/json",
						"Idempotency-Key": id,
					},
					body: data ? JSON.stringify(data) : undefined,
					method: data ? "POST" : "GET",
				});
		}
		const owner = await login("owner"),
			admin = await login("admin");
		const start = "2035-01-01T09:00:00.000Z",
			end = "2035-01-01T10:00:00.000Z";
		const row = {
			title: "Hidden",
			body: "خَاص",
			kind: "event",
			scope: "private",
			state: "open",
			priority: 1,
			start,
			end,
			parentId: null,
			assignee: null,
			version: 0,
		};
		const key = randomUUID();
		const { id } = await (await owner("items", row, key)).json();
		expect(id).toBeTruthy();
		expect((await (await owner("items", row, key)).json()).id).toEqual(id);
		expect((await (await owner("items?q=خاص")).json()).rows.length).toBe(1);
		expect((await (await admin("items?q=Hidden")).json()).rows).toEqual([]);
		expect((await admin("item/" + id)).status).toBe(404);
		expect((await admin("items", row)).status).toBe(403);
		const home = await (
			await admin("home?from=" + start + "&to=" + end)
		).json();
		expect(home.busy).toEqual([{ start, end }]);
		expect(JSON.stringify(home)).not.toContain("Hidden");
		expect((await admin("items", { ...row, scope: "shared" })).status).toBe(
			409,
		);
		expect((await owner("items/" + id, row)).status).toBe(409);
		expect(
			(
				await admin("items", {
					...row,
					kind: "task",
					scope: "shared",
					title: "Shared",
				})
			).status,
		).toBe(200);
		expect((await (await owner("alerts")).json())[0].item.title).toBe("Shared");
	} finally {
		server.close();
	}
});
