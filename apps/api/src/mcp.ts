import { json, Router } from "express";
import { rateLimit } from "express-rate-limit";
import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { db } from "./db.ts";
import { actor, ensure, Failure, guard, hash } from "./auth.ts";
import { visible } from "./records.ts";
import { changes } from "./live.ts";
import { kinds, normalize } from "../../../packages/shared/records.ts";
import { zoned } from "../../../packages/shared/day.ts";
import { initial, setup } from "../../../packages/shared/settings.ts";
import type { User } from "./generated/client.ts";

// Claude (Duet) connector behind a secret link, used with the admin's own Claude account (no API key).
// It reads only Shared records and pending Review items: private and confidential content never reaches the AI.
// It can only add proposals to Review; nothing reaches the owner until the admin approves.
export const mcp = Router();
const local = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
	.describe("Local wall-clock time in the company time zone, YYYY-MM-DDTHH:mm");
const text = (t: string, isError = false) => ({
	content: [{ type: "text" as const, text: t }],
	...(isError && { isError }),
});
async function timezone() {
	const row = await db.setup.findUnique({ where: { id: 1 } });
	return (row ? setup.parse(row.data) : initial).timezone;
}

export function server(admin: User) {
	const s = new McpServer({ name: "executive-assistant", version: "1.0.0" });
	s.registerTool(
		"search_items",
		{
			description:
				"Search the assistant's shared records (meetings, tasks, emails, notes…) and the suggestions already waiting in Review. Check here before proposing, to avoid duplicates. Times are returned in UTC.",
			inputSchema: {
				query: z.string().max(200).optional(),
				kind: z.enum(kinds).optional(),
				from: local.optional(),
				to: local.optional(),
			},
			annotations: { readOnlyHint: true },
		},
		async ({ query, kind, from, to }) => {
			const zone = await timezone();
			const rows = await db.item.findMany({
				where: {
					AND: [visible(admin), { scope: { in: ["shared", "review"] } }],
					...(kind && { kind }),
					...(query && { search: { contains: normalize(query) } }),
					...(from && { end: { gte: new Date(zoned(from, zone)) } }),
					...(to && { start: { lt: new Date(zoned(to, zone)) } }),
				},
				orderBy: { updated: "desc" },
				take: 50,
				select: {
					id: true,
					kind: true,
					scope: true,
					state: true,
					title: true,
					body: true,
					start: true,
					end: true,
				},
			});
			return text(
				JSON.stringify(
					rows.map((r) => ({
						...r,
						scope: r.scope === "review" ? "waiting in Review" : "shared",
						body: r.body.slice(0, 500),
					})),
				),
			);
		},
	);
	s.registerTool(
		"propose",
		{
			description:
				"Add one suggestion (meeting, task, reply draft, briefing, fact or note) to the admin's Review list. It is not published to the owner until the admin approves it. Never invent dates: leave start/end out when unsure and say why in uncertainties.",
			inputSchema: {
				type: z.enum(["event", "task", "draft", "briefing", "fact", "note"]),
				title: z.string().trim().min(1).max(180),
				body: z.string().max(2000),
				start: local.optional(),
				end: local.optional(),
				zone: z
					.string()
					.refine((s) => Intl.supportedValuesOf("timeZone").includes(s))
					.optional()
					.describe(
						"IANA zone that start and end are written in, e.g. Africa/Cairo or Asia/Dubai. Set it to where the person who stated the time is (the admin and owner may be in different countries). Defaults to the company zone.",
					),
				priority: z.number().int().min(0).max(3).default(1),
				evidence: z
					.string()
					.min(3)
					.max(500)
					.describe("Exact quote from the source email or event"),
				source: z
					.string()
					.max(300)
					.describe("Where it came from, e.g. 'Gmail, from Ahmed, subject …'"),
				confidence: z.enum(["low", "medium", "high"]),
				uncertainties: z.array(z.string().max(180)).max(8).default([]),
			},
		},
		async (p) => {
			const zone = p.zone ?? (await timezone());
			const start = p.start ? zoned(p.start, zone) : null;
			const end = p.end ? zoned(p.end, zone) : null;
			if (p.type === "event" && !(start && end && start < end))
				return text("A meeting needs a start before its end.", true);
			const digest = hash(
				"claude:" + JSON.stringify([p.type, p.title, start, p.evidence]),
			);
			const item = await db.$transaction(async (tx) => {
				if (await tx.item.findUnique({ where: { digest } })) return null;
				const item = await tx.item.create({
					data: {
						author: admin.id,
						kind: "proposal",
						scope: "review",
						state: "pending",
						title: p.title,
						body: p.body,
						priority: p.priority,
						start,
						end,
						digest,
						search: normalize(p.title + " " + p.body),
						// same shape as Gemini proposals, so the existing Review and approval work unchanged
						meta: {
							type: p.type,
							title: p.title,
							fields: { body: p.body, start, end },
							evidence: p.evidence,
							uncertainties: p.uncertainties,
							confidence: p.confidence,
							sourceVersion: 0,
							clarify: p.uncertainties.length > 0,
							summary: "Claude · " + p.source,
							change: "unknown",
						},
					},
				});
				await tx.alert.create({
					data: {
						userId: admin.id,
						itemId: item.id,
						version: 1,
						type: "review",
					},
				});
				await tx.audit.create({
					data: {
						userId: admin.id,
						request: randomUUID(),
						target: item.id,
						action: "claude_proposal",
					},
				});
				return item;
			});
			if (!item) return text("Already in Review.");
			changes.emit("changed", admin.id);
			return text("Added to Review for the admin to approve.");
		},
	);
	return s;
}

// when Claude last called with the current link (to the nearest 5 minutes), or null if it never has
async function seen(userId: string) {
	const last = await db.audit.findFirst({
		where: { userId, action: { in: ["claude_link", "claude_used"] } },
		orderBy: { created: "desc" },
	});
	return last?.action === "claude_used" ? last.created : null;
}

const calls = rateLimit({
	limit: 120,
	windowMs: 60000,
	handler: () => {
		throw new Failure(429, "limit");
	},
});
mcp.post("/mcp/:token", calls, json({ limit: "64kb" }), async (req, res) => {
	ensure(/^[a-f0-9]{64}$/.test(req.params.token), 404, "missing");
	const admin = await db.user.findUnique({
		where: { mcp: hash(req.params.token) },
	});
	ensure(admin?.role === "admin", 404, "missing");
	const last = await seen(admin.id);
	if (!last || Date.now() - last.getTime() > 300000)
		await db.audit.create({
			data: {
				userId: admin.id,
				request: randomUUID(),
				target: "company",
				action: "claude_used",
			},
		});
	// stateless: one server per request, nothing kept between calls (works on Vercel)
	const s = server(admin);
	const transport = new StreamableHTTPServerTransport({
		sessionIdGenerator: undefined,
		enableJsonResponse: true,
	});
	res.on("close", () => {
		void transport.close();
		void s.close();
	});
	await s.connect(transport);
	await transport.handleRequest(req, res, req.body);
});
mcp.all("/mcp/:token", (_req, res) => {
	res.status(405).set("Allow", "POST").end();
});

mcp.get("/claude-link", guard, async (_req, res) => {
	const u = actor(res);
	ensure(u.role === "admin");
	res.json({ on: !!u.mcp, seen: u.mcp ? await seen(u.id) : null });
});
mcp.post("/claude-link", guard, json({ limit: "1kb" }), async (req, res) => {
	const u = actor(res);
	ensure(u.role === "admin");
	const { on } = z.object({ on: z.boolean() }).strict().parse(req.body);
	// only the hash is stored, so the link is shown once; a new link cancels the old one
	const token = on ? randomBytes(32).toString("hex") : null;
	await db.$transaction([
		db.user.update({
			where: { id: u.id },
			data: { mcp: token && hash(token) },
		}),
		db.audit.create({
			data: {
				userId: u.id,
				request: res.get("X-Request-ID")!,
				target: "company",
				action: on ? "claude_link" : "claude_off",
			},
		}),
	]);
	res.json({ token });
});
