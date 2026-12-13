import { test, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { db } from "../apps/api/src/db.ts";
import { privacyGate, validate, decide } from "../apps/api/src/ai.ts";
test("evidence and privacy gates, no executable tool output, approval race", async () => {
	const u = await db.user.upsert({
		where: { role: "admin" },
		update: {},
		create: { name: "Test", role: "admin", email: "admin@example.test" },
	});
	const source = await db.item.create({
		data: {
			author: u.id,
			kind: "note",
			scope: "shared",
			title: "Synthetic",
			body: "Call on Monday",
			search: "call",
		},
	});
	process.env.GEMINI_PRIVACY_APPROVED = "no";
	expect(() => privacyGate(source)).toThrow("privacy");
	process.env.GEMINI_PRIVACY_APPROVED = "yes";
	expect(() => privacyGate({ ...source, scope: "internal" })).toThrow(
		"privacy",
	);
	const p = {
		type: "task",
		title: "Call",
		fields: { body: "Call on Monday", start: null, end: null },
		evidence: source.body,
		uncertainties: ["which Monday"],
		confidence: "low",
	};
	const raw = {
		sourceIds: [source.id],
		category: "work",
		priority: 1,
		summary: "Call",
		proposals: [p],
		relatedEntities: [],
		changeType: "request",
		requiresClarification: true,
	};
	expect(validate(raw, source).requiresClarification).toBe(true);
	expect(() =>
		validate({ ...raw, proposals: [{ ...p, type: "send" }] }, source),
	).toThrow();
	expect(() =>
		validate({ ...raw, proposals: [{ ...p, evidence: "invented" }] }, source),
	).toThrow();
	const row = await db.item.create({
		data: {
			author: u.id,
			parentId: source.id,
			kind: "proposal",
			scope: "review",
			state: "pending",
			title: p.title,
			body: source.body,
			search: "call",
			meta: {
				...p,
				sourceVersion: 1,
				clarify: true,
				summary: "Call",
				change: "request",
			},
		},
	});
	const input = {
		action: "approved",
		title: "Edited",
		body: "Call",
		version: 1,
		confirmed: true,
	};
	await expect(
		decide({ ...u, role: "owner" }, row.id, input, randomUUID()),
	).rejects.toThrow("denied");
	const results = await Promise.allSettled([
		decide(u, row.id, input, randomUUID()),
		decide(u, row.id, input, randomUUID()),
	]);
	expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
	expect(
		await db.item.count({
			where: { parentId: source.id, kind: "task", title: "Edited" },
		}),
	).toBe(1);
});
