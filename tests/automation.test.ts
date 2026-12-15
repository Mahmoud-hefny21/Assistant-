import { test, expect, vi } from "vitest";
import { app } from "../apps/api/src/app.ts";
import { once } from "node:events";
import { db } from "../apps/api/src/db.ts";
import { lease } from "../apps/api/src/runner.ts";
import { accountAction } from "../apps/api/src/google.ts";
import { randomUUID } from "node:crypto";
test("cron requires a strong secret, records a heartbeat and excludes overlaps", async () => {
	const key = randomUUID();
	vi.stubEnv("CRON_SECRET", key);
	const server = app.listen(0, "127.0.0.1");
	try {
		await once(server, "listening");
		const url =
			"http://127.0.0.1:" +
			(server.address() as { port: number }).port +
			"/api/v1/cron";
		const call = async (secret: string) =>
			(await fetch(url, { headers: { authorization: "Bearer " + secret } }))
				.status;
		expect(await call(randomUUID())).toBe(401);
		await lease("background", async () => {
			expect(await call(key)).toBe(409);
		});
		expect(await call(key)).toBe(200);
		expect(
			(await db.runner.findUniqueOrThrow({ where: { key: "background" } }))
				.result,
		).toBe("ok");
	} finally {
		server.close();
		vi.unstubAllEnvs();
	}
});
test("sync is opt in and excludes send permissions and other users", async () => {
	const u = await db.user.upsert({
		where: { role: "admin" },
		create: { role: "admin", name: "Test", email: "admin@example.test" },
		update: {},
	});
	for (const provider of ["gmail", "calendar", "send"]) {
		const a = await db.account.create({
			data: {
				userId: u.id,
				provider,
				secret: "fixture",
				address: randomUUID() + "@example.test",
				status: "authorized",
			},
		});
		try {
			expect(a.automatic).toBe(false);
			await expect(
				accountAction(a.id, { ...u, id: randomUUID() }, "enable"),
			).rejects.toThrow("denied");
			if (provider === "send")
				await expect(accountAction(a.id, u, "enable")).rejects.toThrow(
					"denied",
				);
			else {
				await accountAction(a.id, u, "enable");
				expect(
					(await db.account.findUniqueOrThrow({ where: { id: a.id } }))
						.automatic,
				).toBe(true);
				await accountAction(a.id, u, "disable");
			}
		} finally {
			await db.account.delete({ where: { id: a.id } });
		}
	}
});
