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
		const privateAccount = await db.account.create({
			data: {
				userId: owner.id,
				provider: "gmail",
				address: "never-disclose@example.test",
				status: "error",
				secret: "private-credential",
			},
		});
		const ownerSession = hash(randomUUID());
		await db.session.create({
			data: {
				userId: owner.id,
				hash: ownerSession,
				expires: new Date(Date.now() + 60000),
			},
		});
		const operations = () => fetch(base + "operations", { headers });
		const snapshot = await (await operations()).json();
		expect(snapshot.accounts).toContainEqual({
			provider: "gmail",
			status: "error",
			synced: null,
			mine: false,
		});
		expect(snapshot.sessions).toBeGreaterThan(0);
		for (const hidden of [
			privateAccount.id,
			privateAccount.address,
			privateAccount.secret,
			ownerSession,
		])
			expect(JSON.stringify(snapshot)).not.toContain(hidden);
		const endSessions = (id: string) =>
			fetch(base + "operations/end-sessions", {
				method: "POST",
				headers,
				body: JSON.stringify({ id, confirm: "end" }),
			});
		expect((await endSessions(admin.id)).status).toBe(404);
		expect((await endSessions(owner.id)).status).toBe(200);
		expect(
			await db.session.findUnique({ where: { hash: ownerSession } }),
		).toBeNull();
		expect((await (await operations()).json()).history[0].action).toBe(
			"end_sessions",
		);
		await db.account.delete({ where: { id: privateAccount.id } });
		const start = new Date("2042-01-03T10:00Z"),
			end = new Date(+start + 3600000);
		const values = {
			kind: "event",
			author: admin.id,
			title: "protected",
			body: "",
			search: "protected",
			scope: "shared",
			start,
			end,
		} as const;
		const meeting = await db.item.create({ data: values });
		const move = (version: number, action: string) =>
			fetch(base + "trash/" + meeting.id, {
				method: "POST",
				headers: { ...headers, "Idempotency-Key": randomUUID() },
				body: JSON.stringify({ version, action }),
			});
		expect((await move(1, "trash")).status).toBe(200);
		expect((await move(1, "trash")).status).toBe(409);
		expect((await fetch(base + "item/" + meeting.id, { headers })).status).toBe(
			404,
		);
		const blocker = await db.item.create({ data: values });
		expect((await move(2, "restore")).status).toBe(409);
		await db.item.update({
			where: { id: blocker.id },
			data: { state: "cancelled" },
		});
		expect((await move(2, "restore")).status).toBe(200);
		expect(
			(await db.item.findUniqueOrThrow({ where: { id: meeting.id } })).state,
		).toBe("open");
		expect((await move(3, "trash")).status).toBe(200);
		await db.session.update({
			where: { hash: hash(key) },
			data: { userId: owner.id },
		});
		expect((await save()).status).toBe(403);
		expect((await operations()).status).toBe(403);
		expect((await endSessions(owner.id)).status).toBe(403);
		expect((await move(4, "restore")).status).toBe(404);
		expect(
			(await (await fetch(base + "trash", { headers })).json()).rows,
		).toHaveLength(0);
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
