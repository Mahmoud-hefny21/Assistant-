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
						"Content-Type":
							typeof data === "string" ? "text/plain" : "application/json",
						"Idempotency-Key": id,
					},
					body:
						typeof data === "string"
							? data
							: data
								? JSON.stringify(data)
								: undefined,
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
		const doc = await (
			await owner("items", { ...row, kind: "document" })
		).json();
		const path = "files/" + doc.id;
		const content = "وثيقة خاصة";
		const version = await (await owner(path, content)).json();
		expect(version.id).toBeTruthy();
		expect((await (await owner(path, content)).json()).id).toBe(version.id);
		expect(await (await owner(path + "/" + version.id)).text()).toBe(content);
		expect((await admin(path + "/" + version.id)).status).toBe(404);
		expect((await admin(path, "overwrite")).status).toBe(404);
		expect(
			(await admin("grant/" + doc.id, { version: 1, allow: true })).status,
		).toBe(403);
		expect(
			(await owner("grant/" + doc.id, { version: 1, allow: true })).status,
		).toBe(200);
		expect(await (await admin(path + "/" + version.id)).text()).toBe(content);
		expect((await admin(path, "overwrite")).status).toBe(403);
		expect(
			(await owner("grant/" + doc.id, { version: 2, allow: false })).status,
		).toBe(200);
		expect((await admin(path + "/" + version.id)).status).toBe(404);
		const exported = {
			label: "Synthetic",
			text: "31/01/2026, 3:15 PM - Sara: multiline\\nhello",
			mdy: false,
			shared: false,
		};
		expect((await (await owner("import", exported)).json()).count).toBe(1);
		expect((await (await owner("import", exported)).json()).count).toBe(0);
		expect((await (await owner("items", row, key)).json()).id).toEqual(id);
		expect(
			(await (await owner("items?q=خاص&kind=event")).json()).rows.length,
		).toBe(1);
		expect((await (await admin("items?q=Hidden")).json()).rows).toEqual([]);
		expect((await admin("item/" + id)).status).toBe(404);
		expect((await admin("items", row)).status).toBe(403);
		const home = await (
			await admin("home?from=" + start + "&to=" + end)
		).json();
		expect(home.busy).toEqual([{ start, end }]);
		const search = { kind: "event", q: "خَاص Hidden" };
		expect((await (await owner("search", search)).json()).rows).toHaveLength(1);
		expect((await (await admin("search", search)).json()).rows).toHaveLength(0);
		const original = (
			await (await owner("search", { kind: "message", q: "multiline" })).json()
		).rows[0];
		expect(
			(
				await owner("items", {
					...row,
					kind: "draft",
					title: "Reply",
					parentId: original.id,
					start: null,
					end: null,
				})
			).status,
		).toBe(200);
		expect(
			(
				await owner("items", {
					...row,
					kind: "request",
					title: "Decision",
					start: null,
					end: null,
				})
			).status,
		).toBe(200);
		const day = "home?from=" + start + "&to=" + end;
		const mine = await (await owner(day)).json();
		expect(mine.replies[0].sender).toBe("Sara");
		expect(mine.decisions[0].title).toBe("Decision");
		expect(await (await admin(day)).text()).not.toContain("Sara");
		const series = {
			...row,
			title: "Series",
			repeat: { frequency: "daily", count: 3 },
			start: "2034-12-31T09:00:00.000Z",
			end: "2034-12-31T10:00:00.000Z",
		};
		expect((await owner("items", series)).status).toBe(409);
		expect((await (await owner("items?q=Series")).json()).rows).toHaveLength(0);
		expect(
			(
				await owner("items", {
					...series,
					start: "2035-02-01T09:00:00.000Z",
					end: "2035-02-01T10:00:00.000Z",
				})
			).status,
		).toBe(200);
		expect((await (await owner("items?q=Series")).json()).rows).toHaveLength(3);
		const soon = new Date(Date.now() + 3600000).toISOString();
		expect(
			(
				await owner("items", {
					...row,
					kind: "task",
					title: "Private deadline",
					start: soon,
					end: null,
				})
			).status,
		).toBe(200);
		expect(await (await owner("report?days=1")).text()).toContain(
			"Private deadline",
		);
		expect(await (await admin("report?days=7")).text()).not.toContain(
			"Private deadline",
		);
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
