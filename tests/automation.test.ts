import { test, expect, vi } from "vitest";
import { app } from "../apps/api/src/app.ts";
import { once } from "node:events";
import { db } from "../apps/api/src/db.ts";
import { lease } from "../apps/api/src/runner.ts";
import { accountAction } from "../apps/api/src/google.ts";
import { randomUUID } from "node:crypto";
import { tick } from "../apps/api/src/jobs.ts";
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
test("one background run syncs every page of every account and skips a broken one", async () => {
	const user = await db.user.upsert({
		where: { role: "admin" },
		update: {},
		create: { role: "admin", name: "Test", email: "admin@example.test" },
	});
	const [mail, calendar, broken] = await Promise.all(
		["gmail", "calendar", "gmail"].map((provider) =>
			db.account.create({
				data: {
					userId: user.id,
					provider,
					address: randomUUID() + "@example.test",
					secret: "sealed",
					status: "more",
					automatic: true,
				},
			}),
		),
	);
	const pages = new Map([
		[mail.id, 3],
		[calendar.id, 2],
	]);
	const calls: string[] = [];
	// stands in for Google: each call is one page; the broken one fails before recording an error
	const run = (id: string) =>
		lease("account:" + id, async () => {
			calls.push(id);
			if (id === broken.id) throw Error("provider");
			const left = (pages.get(id) ?? 1) - 1;
			pages.set(id, left);
			await db.account.update({
				where: { id },
				data: { status: left > 0 ? "more" : "ok" },
			});
		});
	const ids = [mail.id, calendar.id, broken.id];
	try {
		await tick(20000, run);
		const count = (id: string) => calls.filter((c) => c === id).length;
		expect(count(mail.id)).toBe(3);
		expect(count(calendar.id)).toBe(2);
		expect(count(broken.id)).toBe(1);
	} finally {
		await db.runner.deleteMany({
			where: { key: { in: ids.map((id) => "account:" + id) } },
		});
		await db.account.deleteMany({ where: { id: { in: ids } } });
	}
});
