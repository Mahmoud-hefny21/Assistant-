import { test, expect, vi } from "vitest";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { hash } from "../apps/api/src/auth.ts";
import { app } from "../apps/api/src/app.ts";
import { db } from "../apps/api/src/db.ts";
import { autoAnalyze } from "../apps/api/src/ai.ts";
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
		// delete forever: only from Trash, and the row really leaves the database
		const erase = (id: string) =>
			fetch(base + "trash/" + id, {
				method: "DELETE",
				headers: { ...headers, "Idempotency-Key": randomUUID() },
			});
		expect((await erase(meeting.id)).status).toBe(404);
		const gone = await db.item.create({
			data: { ...values, state: "cancelled", previousState: "open" },
		});
		const child = await db.item.create({
			data: { ...values, parentId: gone.id, state: "cancelled" },
		});
		expect((await erase(gone.id)).status).toBe(409);
		await db.item.delete({ where: { id: child.id } });
		await db.alert.create({
			data: { userId: meeting.author, itemId: gone.id, version: 1, type: "x" },
		});
		expect((await erase(gone.id)).status).toBe(200);
		expect(await db.item.findUnique({ where: { id: gone.id } })).toBeNull();
		// Review lists only what still needs a look; the home cards count what is ahead
		const decided = await db.item.create({
			data: {
				author: meeting.author,
				kind: "proposal",
				scope: "review",
				state: "approved",
				title: "decided",
				body: "",
				search: "decided",
			},
		});
		const listed = await (
			await fetch(base + "items?kind=proposal", { headers })
		).json();
		expect(listed.rows.map((r: { id: string }) => r.id)).not.toContain(
			decided.id,
		);
		const home = async () =>
			(
				await fetch(
					base + "home?from=2026-01-01T00:00:00Z&to=2026-01-02T00:00:00Z",
					{ headers },
				)
			).json();
		const before = await home();
		const day = (n: number) => new Date(Date.now() + n * 86400000);
		for (const n of [30, -30]) {
			await db.item.create({
				data: { ...values, start: day(n), end: day(n + 0.01) },
			});
			await db.item.create({
				data: { ...values, kind: "task", start: day(n), end: null },
			});
		}
		const after = await home();
		expect(after.meetings - before.meetings).toBe(1);
		expect(after.upcoming - before.upcoming).toBe(1);
		// Review suggestions: only decided ones, and only the admin's own
		const other = await db.user.findUniqueOrThrow({ where: { role: "owner" } });
		for (const [state, author, status] of [
			["pending", meeting.author, 404],
			["rejected", other.id, 404],
			["rejected", meeting.author, 200],
			["approved", meeting.author, 200],
		] as const) {
			const p = await db.item.create({
				data: {
					author,
					kind: "proposal",
					scope: "review",
					state,
					title: "p",
					body: "",
					search: "p",
				},
			});
			expect((await erase(p.id)).status).toBe(status);
			expect(!!(await db.item.findUnique({ where: { id: p.id } }))).toBe(
				status !== 200,
			);
		}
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
test("background analysis reads only shared sources, once, and leaves suggestions for approval", async () => {
	const tag = randomUUID();
	vi.stubEnv("GEMINI_API_KEY", "fixture");
	vi.stubEnv("GEMINI_FREE_PROJECT_VERIFIED", "yes");
	vi.stubEnv("GEMINI_PRIVACY_APPROVED", "yes");
	const sent: string[] = [];
	// stands in for Gemini: proposes one task quoting the source, only for this test's sources
	vi.stubGlobal(
		"fetch",
		vi.fn(async (_url: string, init: RequestInit) => {
			const prompt = JSON.parse(String(init.body)).contents[0].parts[0].text;
			const source = JSON.parse(prompt) as { id: string; body: string };
			sent.push(source.body);
			const mine = source.body.includes(tag);
			const text = JSON.stringify({
				sourceIds: [source.id],
				category: "work",
				priority: 1,
				summary: "Call",
				proposals: mine
					? [
							{
								type: "task",
								title: "Call the bank",
								fields: { body: source.body, start: null, end: null },
								evidence: source.body,
								uncertainties: [],
								confidence: "medium",
							},
						]
					: [],
				relatedEntities: [],
				changeType: "request",
				requiresClarification: false,
			});
			return Response.json({
				candidates: [{ content: { parts: [{ text }] } }],
				usageMetadata: { promptTokenCount: 10, totalTokenCount: 20 },
			});
		}),
	);
	// the setup test above created the row; change it only for this test
	const before = await db.setup.findUniqueOrThrow({ where: { id: 1 } });
	await db.setup.update({
		where: { id: 1 },
		data: {
			data: {
				...(before.data as object),
				daily: 500,
				paused: false,
				model: "gemini-test",
			},
		},
	});
	const admin = await db.user.upsert({
		where: { role: "admin" },
		update: {},
		create: { name: "Test", role: "admin", email: "admin@example.test" },
	});
	const owner = await db.user.upsert({
		where: { role: "owner" },
		update: {},
		create: { name: "Owner", role: "owner", email: "owner@example.test" },
	});
	const ids: string[] = [];
	for (const scope of ["private", "confidential"] as const)
		ids.push(
			(
				await db.item.create({
					data: {
						author: owner.id,
						kind: "message",
						scope,
						title: "owner " + scope,
						body: `Call the bank on Monday owner ${scope} ${tag}`,
						search: tag,
					},
				})
			).id,
		);
	for (const scope of ["shared", "internal", "confidential"] as const)
		ids.push(
			(
				await db.item.create({
					data: {
						author: admin.id,
						kind: "note",
						scope,
						title: scope,
						body: `Call the bank on Monday ${scope} ${tag}`,
						search: tag,
					},
				})
			).id,
		);
	try {
		await autoAnalyze(Date.now() + 20000);
		const mine = sent.filter((b) => b.includes(tag));
		expect(mine).toEqual([`Call the bank on Monday shared ${tag}`]);
		const proposals = await db.item.findMany({
			where: { parentId: { in: ids }, kind: "proposal" },
		});
		expect(proposals.map((p) => [p.parentId, p.state, p.scope])).toEqual([
			[ids[2], "pending", "review"],
		]);
		// the next run does not analyze the same version again
		await autoAnalyze(Date.now() + 20000);
		expect(sent.filter((b) => b.includes(tag))).toHaveLength(1);
	} finally {
		await db.alert.deleteMany({ where: { item: { parentId: { in: ids } } } });
		await db.item.deleteMany({ where: { parentId: { in: ids } } });
		await db.item.deleteMany({ where: { id: { in: ids } } });
		await db.setup.update({
			where: { id: 1 },
			data: { data: before.data as object },
		});
		vi.unstubAllGlobals();
		vi.unstubAllEnvs();
	}
});
