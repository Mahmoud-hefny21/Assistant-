import { test, expect } from "vitest";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { hash } from "../apps/api/src/auth.ts";
import { app } from "../apps/api/src/app.ts";
import { db } from "../apps/api/src/db.ts";
import { decide } from "../apps/api/src/ai.ts";
import { visible } from "../apps/api/src/records.ts";

test("Claude connector: secret link, no private/confidential reads, proposals only land in Review", async () => {
	const server = app.listen(0, "127.0.0.1");
	const tag = randomUUID().slice(0, 8);
	const token = randomUUID().replaceAll("-", "").repeat(2);
	try {
		await once(server, "listening");
		const base =
			"http://127.0.0.1:" +
			(server.address() as { port: number }).port +
			"/api/v1/mcp/";
		const [admin, owner] = await Promise.all(
			(["admin", "owner"] as const).map((role) =>
				db.user.upsert({
					where: { role },
					create: { role, name: role, email: role + "@example.test" },
					update: {},
				}),
			),
		);
		await db.user.update({
			where: { id: admin.id },
			data: { mcp: hash(token) },
		});
		for (const [author, scope] of [
			[owner, "shared"],
			[owner, "private"],
			[owner, "confidential"],
			[admin, "confidential"],
			[admin, "internal"],
		] as const)
			await db.item.create({
				data: {
					author: author.id,
					kind: "note",
					scope,
					title: `${scope} ${tag}`,
					body: "",
					search: `${scope} ${tag}`,
					// the admin is granted the private note: still never sent to Claude
					...(scope === "private" && { viewerId: admin.id }),
				},
			});
		let id = 0;
		const call = async (name: string, args: object, link = token) => {
			const r = await fetch(base + link, {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Accept: "application/json, text/event-stream",
				},
				body: JSON.stringify({
					jsonrpc: "2.0",
					id: ++id,
					method: "tools/call",
					params: { name, arguments: args },
				}),
			});
			return { status: r.status, body: r.ok ? await r.json() : null };
		};
		// wrong or missing link: nothing
		expect((await call("search_items", {}, "0".repeat(64))).status).toBe(404);
		expect((await fetch(base + token)).status).toBe(405);
		// a wrong link or a GET never counts as a connection
		expect(
			await db.audit.count({
				where: { userId: admin.id, action: "claude_used" },
			}),
		).toBe(0);
		// reads: only Shared, never private, confidential or internal notes
		const found = await call("search_items", { query: tag });
		const titles = JSON.parse(found.body.result.content[0].text).map(
			(r: { title: string }) => r.title,
		);
		expect(titles).toEqual([`shared ${tag}`]);
		await call("search_items", { query: tag });
		expect(
			await db.audit.count({
				where: { userId: admin.id, action: "claude_used" },
			}),
		).toBe(1);
		// writes: a meeting in Cairo/Dubai local time lands in Review only, once
		const meeting = {
			type: "event",
			title: `Meet Ahmed ${tag}`,
			body: "Project review",
			start: "2026-12-20T10:00",
			end: "2026-12-20T11:00",
			evidence: "Can we meet Sunday at 10?",
			source: "Gmail, from Ahmed",
			confidence: "high",
		};
		expect(
			(await call("propose", meeting)).body.result.content[0].text,
		).toMatch("Added");
		expect(
			(await call("propose", meeting)).body.result.content[0].text,
		).toMatch("Already");
		// a time stated in Cairo is read as Cairo, whatever the company zone is
		await call("propose", {
			...meeting,
			title: `Cairo ${tag}`,
			zone: "Africa/Cairo",
		});
		const cairo = await db.item.findFirstOrThrow({
			where: { title: `Cairo ${tag}` },
		});
		expect(cairo.start?.toISOString()).toBe("2026-12-20T08:00:00.000Z");
		const bad = await call("propose", { ...meeting, end: undefined });
		expect(bad.body.result.isError).toBe(true);
		const row = await db.item.findFirstOrThrow({
			where: { title: meeting.title, kind: "proposal" },
		});
		expect(row).toMatchObject({
			scope: "review",
			state: "pending",
			author: admin.id,
		});
		expect(row.start?.toISOString()).toBe("2026-12-20T06:00:00.000Z"); // Asia/Dubai, UTC+4
		const ownerSees = () =>
			db.item.count({ where: { ...visible(owner), title: meeting.title } });
		expect(await ownerSees()).toBe(0);
		// the admin approves: now the owner sees the meeting
		await decide(
			admin,
			row.id,
			{
				action: "approved",
				title: meeting.title,
				body: meeting.body,
				version: 1,
				confirmed: true,
			},
			randomUUID(),
		);
		expect(await ownerSees()).toBe(1);
		// Claude's unchecked quote stays with the admin
		const approved = await db.item.findFirstOrThrow({
			where: { title: meeting.title, kind: "event" },
		});
		expect(approved.meta).toEqual({ origin: "approved" });
		// turning the link off locks Claude out
		await db.user.update({ where: { id: admin.id }, data: { mcp: null } });
		expect((await call("search_items", {})).status).toBe(404);
	} finally {
		server.close();
	}
});
