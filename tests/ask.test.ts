import { test, expect } from "vitest";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { hash } from "../apps/api/src/auth.ts";
import { app } from "../apps/api/src/app.ts";
import { db } from "../apps/api/src/db.ts";
import { normalize } from "../packages/shared/records.ts";
import { period } from "../apps/api/src/period.ts";
test("assistant understands which days are asked about", () => {
	// Thursday 17 Dec 2026, local midnight in Cairo (UTC+2)
	const from = Date.parse("2026-12-16T22:00:00Z");
	const span = (q: string) => {
		const p = period(normalize(q), from);
		if (!p) return null;
		const day = (ms: number) =>
			new Date(ms + 2 * 3600000).toISOString().slice(5, 10);
		return day(p.from) + " " + day(p.to);
	};
	for (const [q, want] of [
		["what i have next week", "12-18 12-25"],
		["after 2 weeks what i have", "12-31 01-07"],
		["عندي إيه الأسبوع الجاي", "12-18 12-25"],
		["بعد أسبوعين", "12-31 01-07"],
		["بعد ٣ أيام", "12-20 12-21"],
		["next 2 weeks", "12-17 12-31"],
		["this week", "12-17 12-24"],
		["meetings on sunday", "12-20 12-21"],
		["يوم الخميس", "12-17 12-18"],
		["20/12", "12-20 12-21"],
		["21 ديسمبر", "12-21 12-22"],
		["jan 5", "01-05 01-06"],
		["يوم 19", "12-19 12-20"],
		["next month", "01-01 02-01"],
		["بعد بكرة", "12-19 12-20"],
	])
		expect([q, span(q)]).toEqual([q, want]);
	for (const q of ["budget report", "next", "what do i have"])
		expect(span(q)).toBeNull();
});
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
		for (const q of ["what i have next week", "what's next?", "ورايا ايه"])
			expect(titles(await ask(q))).toContain("Tomorrow board meeting " + tag);
		expect((await ask("what i have next week")).intent).toBe("period");
		expect(titles(await ask("what's next?"))).not.toContain("Owner secret");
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
