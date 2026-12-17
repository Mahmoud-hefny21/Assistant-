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
	// Local times become UTC on the server (Cairo: +2 in winter, +3 in summer); untimed events are dropped, not fatal.
	const ev = (start: string | null, end: string | null) =>
		validate(
			{
				...raw,
				requiresClarification: false,
				proposals: [
					{ ...p, type: "event", fields: { ...p.fields, start, end } },
				],
			},
			{ ...source, zone: "Africa/Cairo" },
		);
	expect(
		ev("2026-12-17T11:30", "2026-12-17T12:30").proposals[0].fields,
	).toMatchObject({
		start: "2026-12-17T09:30:00.000Z",
		end: "2026-12-17T10:30:00.000Z",
	});
	expect(
		ev("2026-07-01T11:30:00", "2026-07-01T12:30:00").proposals[0].fields.start,
	).toBe("2026-07-01T08:30:00.000Z");
	expect(ev(null, null)).toMatchObject({
		proposals: [],
		requiresClarification: true,
	});
	expect(() => ev("2026-12-17T11:30Z", "2026-12-17T12:30Z")).toThrow();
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
				// stored proposals hold UTC times (as validate() returns them)
				fields: { ...p.fields, start: "2026-12-17T09:30:00.000Z", end: null },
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
