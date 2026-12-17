import { test, expect } from "vitest";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { hash } from "../apps/api/src/auth.ts";
import { app } from "../apps/api/src/app.ts";
import { db } from "../apps/api/src/db.ts";

test("activity log shows who did what, but never the owner's private work", async () => {
	const server = app.listen(0, "127.0.0.1");
	const ids: string[] = [];
	const tag = randomUUID();
	try {
		await once(server, "listening");
		const url =
			"http://127.0.0.1:" +
			(server.address() as { port: number }).port +
			"/api/v1/operations";
		const [admin, owner] = await Promise.all(
			(["admin", "owner"] as const).map((role) =>
				db.user.upsert({
					where: { role },
					create: { role, name: role, email: role + "@example.test" },
					update: {},
				}),
			),
		);
		for (const scope of ["shared", "private", "confidential"] as const) {
			const item = await db.item.create({
				data: {
					author: owner.id,
					kind: "task",
					scope,
					title: scope + " " + tag,
					body: "",
					search: scope + " " + tag,
				},
			});
			ids.push(item.id);
			await db.audit.create({
				data: {
					userId: owner.id,
					request: randomUUID(),
					target: item.id,
					action: "edit",
				},
			});
		}
		await db.audit.create({
			data: {
				userId: owner.id,
				request: randomUUID(),
				target: "self",
				action: "login",
			},
		});
		await db.audit.create({
			data: {
				userId: owner.id,
				request: randomUUID(),
				target: "import-" + tag,
				action: "import",
			},
		});
		const key = randomUUID();
		await db.session.create({
			data: {
				userId: admin.id,
				hash: hash(key),
				expires: new Date(Date.now() + 60000),
			},
		});
		const res = await fetch(url, {
			headers: { cookie: "__Host-session=" + key },
		});
		expect(res.status).toBe(200);
		const { history } = (await res.json()) as {
			history: { action: string; by: string; item?: { title: string } }[];
		};
		const owners = history.filter((h) => h.by === "owner");
		expect(owners.map((h) => h.item?.title)).toContain("shared " + tag);
		expect(owners.some((h) => h.action === "login")).toBe(true);
		expect(JSON.stringify(history)).not.toContain("private " + tag);
		expect(JSON.stringify(history)).not.toContain("confidential " + tag);
		expect(owners.some((h) => h.action === "import")).toBe(false);
		// a leaked private entry would show up as an edit with no visible record
		expect(owners.filter((h) => h.action === "edit" && !h.item)).toHaveLength(
			0,
		);
	} finally {
		await db.audit.deleteMany({
			where: { target: { in: [...ids, "import-" + tag] } },
		});
		await db.item.deleteMany({ where: { id: { in: ids } } });
		server.close();
	}
});
