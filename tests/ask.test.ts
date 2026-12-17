import { test, expect } from "vitest";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { hash } from "../apps/api/src/auth.ts";
import { app } from "../apps/api/src/app.ts";
import { db } from "../apps/api/src/db.ts";
import { normalize } from "../packages/shared/records.ts";
test("assistant answers locally from records the caller may see and never writes", async () => {
	const server = app.listen(0, "127.0.0.1");
	const tag = randomUUID().slice(0, 8);
	const ids: string[] = [];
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
		const owner = await db.user.upsert({
			where: { role: "owner" },
			create: { role: "owner", name: "Owner", email: "owner@example.test" },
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
		const day = 86400000;
		const today = new Date();
		today.setUTCHours(0, 0, 0, 0);
		const add = async (
			title: string,
			kind: "task" | "event",
			scope: "shared" | "private",
			start: number,
		) => {
			const row = await db.item.create({
				data: {
					author: owner.id,
					kind,
					scope,
					title: title + " " + tag,
					body: "",
					search: normalize(title + " " + tag),
					start: new Date(start),
					end: kind === "event" ? new Date(start + 3600000) : null,
				},
			});
			ids.push(row.id);
		};
		await add("Shared overdue", "task", "shared", +today - day);
		await add("Owner secret", "task", "private", +today - day);
		await add(
			"Tomorrow board meeting",
			"event",
			"shared",
			+today + day + 9 * 3600000,
		);
		const ask = async (q: string) => {
			const res = await fetch(base + "ask", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					cookie: "__Host-session=" + key,
					origin: process.env.BASE_URL!,
					"x-workspace": "1",
					"Idempotency-Key": randomUUID(),
				},
				body: JSON.stringify({ q, from: today.toISOString() }),
			});
			expect(res.status).toBe(200);
			return (await res.json()) as {
				intent: string;
				items: { title: string }[];
			};
		};
		const titles = (a: { items: { title: string }[] }) =>
			a.items.map((i) => i.title).join("|");
		const overdue = await ask("إيه الحاجات اللي اتأخرت مني؟");
		expect(overdue.intent).toBe("overdue");
		expect(titles(overdue)).toContain("Shared overdue " + tag);
		expect(titles(overdue)).not.toContain("Owner secret");
		const tomorrow = await ask("What do I have tomorrow?");
		expect(tomorrow.intent).toBe("tomorrow");
		expect(titles(tomorrow)).toContain("Tomorrow board meeting " + tag);
		const week = await ask("لخصلي الأسبوع اللي فات");
		expect(week.intent).toBe("week");
		expect((await ask("عندي إيه النهارده؟")).intent).toBe("today");
		expect((await ask("مين مستني مني رد؟")).intent).toBe("waiting");
		const search = await ask("secret " + tag);
		expect(search.intent).toBe("search");
		expect(search.items).toHaveLength(0);
		const before = await db.item.count();
		const remind = await ask("فكرني أكلم أحمد بعد الاجتماع");
		expect(remind.intent).toBe("remind");
		expect(await db.item.count()).toBe(before);
	} finally {
		await db.item.deleteMany({ where: { id: { in: ids } } });
		server.close();
	}
});
