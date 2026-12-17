import { Router, json } from "express";
import { z } from "zod";
import { actor, guard, ensure } from "./auth.ts";
import { db } from "./db.ts";
import { initial, profile, setup } from "../../../packages/shared/settings.ts";
export const workspace = Router();
workspace.use(guard, json({ limit: "256kb" }));
workspace.get("/me", async (_req, res) => {
	const u = actor(res);
	const [settings, people] = await Promise.all([
		db.setup.findUnique({ where: { id: 1 } }),
		db.user.findMany({ select: { id: true, name: true, role: true } }),
	]);
	const config = settings ? setup.parse(settings.data) : initial;
	res.json({
		id: u.id,
		name: u.name,
		email: u.email,
		role: u.role,
		profile: { ...initial.owner, ...(u.profile as object), name: u.name },
		people,
		poll: !!process.env.VERCEL,
		// sent here so the page needs no separate /push request on every load and poll
		push: pushApp(),
		company: config.company,
		logo: config.logo,
		timezone: config.timezone,
		version: settings?.version || 0,
		config: u.role === "admin" ? config : undefined,
		geminiPrivacyApproved:
			u.role === "admin"
				? process.env.GEMINI_PRIVACY_APPROVED === "yes"
				: undefined,
	});
});
workspace.put("/setup", async (req, res) => {
	const u = actor(res);
	ensure(u.role === "admin");
	const { version, data } = z
		.object({ version: z.number().int().nonnegative(), data: setup })
		.parse(req.body);
	data.ownerEmail = data.ownerEmail.toLowerCase();
	ensure(data.ownerEmail !== u.email, 400, "invalid");
	await db.$transaction(async (tx) => {
		const existing = await tx.user.findUnique({ where: { role: "owner" } });
		ensure(
			!existing?.subject || existing.email === data.ownerEmail,
			409,
			"bound",
		);
		if (version === 0) await tx.setup.create({ data: { data } });
		else
			await tx.setup.update({
				where: { id: 1, version },
				data: { data, version: { increment: 1 } },
			});
		if (data.ownerEmail) {
			const values = {
				email: data.ownerEmail,
				name: data.owner.name,
				profile: data.owner,
			};
			if (existing && existing.email !== data.ownerEmail)
				ensure(
					!(await tx.item.count({ where: { viewerId: existing.id } })),
					409,
					"bound",
				);
			if (existing)
				ensure(
					(
						await tx.user.updateMany({
							where: { id: existing.id, subject: existing.subject },
							data: values,
						})
					).count === 1,
					409,
					"bound",
				);
			else await tx.user.create({ data: { role: "owner", ...values } });
		} else ensure(!existing, 409, "bound");
		await tx.audit.create({
			data: {
				userId: u.id,
				request: res.get("X-Request-ID")!,
				action: "setup",
				target: "company",
			},
		});
	});
	res.json({ ok: true });
});
workspace.put("/profile", async (req, res) => {
	const u = actor(res),
		data = profile.parse(req.body);
	await db.$transaction(async (tx) => {
		await tx.user.update({
			where: { id: u.id },
			data: { profile: data, name: data.name },
		});
		await tx.audit.create({
			data: {
				userId: u.id,
				action: "profile",
				request: res.get("X-Request-ID")!,
				target: "profile",
			},
		});
		if (u.role === "owner") {
			const settings = await tx.setup.findUniqueOrThrow({ where: { id: 1 } });
			await tx.setup.update({
				where: { id: 1, version: settings.version },
				data: {
					data: { ...setup.parse(settings.data), owner: data },
					version: { increment: 1 },
				},
			});
		}
	});
	res.json({ ok: true });
});
import { records } from "./records.ts";
import { google } from "./google.ts";
import { ai } from "./ai.ts";
import { documents } from "./documents.ts";
import { outbound } from "./send.ts";
import { push, pushApp } from "./push.ts";
import { meta } from "./meta.ts";
import { chat } from "./import.ts";
import { operations } from "./operations.ts";
workspace.use(operations);
workspace.use(records, google, ai, documents, outbound, push, chat, meta);
