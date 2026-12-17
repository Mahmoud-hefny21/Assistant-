import { rm } from "node:fs/promises";
import { resolve } from "node:path";
import { Router } from "express";
import { z } from "zod";
import { db } from "./db.ts";
import { actor, ensure } from "./auth.ts";
import { changes } from "./live.ts";
import { root } from "./documents.ts";
import { recoverable } from "../../../packages/shared/records.ts";

export const recovery = Router();
recovery.get("/trash", async (req, res) => {
	const before = z.uuid().optional().parse(req.query.cursor);
	const where = { author: actor(res).id, previousState: { not: null } };
	if (before)
		ensure(
			await db.item.findFirst({
				where: { ...where, id: before },
				select: { id: true },
			}),
			404,
			"missing",
		);
	const rows = await db.item.findMany({
		where,
		select: { id: true, title: true, kind: true, updated: true, version: true },
		orderBy: [{ updated: "desc" }, { id: "desc" }],
		take: 41,
		...(before ? { cursor: { id: before }, skip: 1 } : {}),
	});
	res.json({
		rows: rows.slice(0, 40),
		next: rows.length > 40 ? rows[39].id : null,
	});
});
// Permanent delete: a record already in Trash, or a Review suggestion that was already decided.
recovery.delete("/trash/:id", async (req, res) => {
	const user = actor(res);
	const id = z.uuid().parse(req.params.id);
	const request = z.uuid().parse(req.get("Idempotency-Key"));
	await db.$transaction(async (tx) => {
		const row = await tx.item.findFirst({
			where: {
				id,
				author: user.id,
				accountId: null,
				external: null,
				OR: [
					{ kind: { in: [...recoverable] }, previousState: { not: null } },
					{
						kind: "proposal",
						scope: "review",
						state: { in: ["approved", "rejected"] },
					},
				],
			},
		});
		ensure(row, 404, "missing");
		ensure(
			!(await tx.item.count({ where: { parentId: id } })),
			409,
			"linked",
		);
		// a send attempt is history that must stay
		ensure(
			!(await tx.delivery.count({ where: { itemId: id } })),
			409,
			"delivery",
		);
		const files = await tx.revision.findMany({
			where: { itemId: id },
			select: { sha: true },
		});
		await tx.alert.deleteMany({ where: { itemId: id } });
		await tx.revision.deleteMany({ where: { itemId: id } });
		await tx.item.delete({ where: { id } });
		// the same file may belong to another record: keep it then
		for (const { sha } of files)
			if (!(await tx.revision.count({ where: { sha } })))
				await tx.payload.deleteMany({ where: { sha } });
		await tx.audit.create({
			data: { userId: user.id, request, target: id, action: "purge" },
		});
	});
	await rm(resolve(root(), id), { recursive: true, force: true });
	changes.emit("changed", user.id);
	res.json({ ok: true });
});
recovery.post("/trash/:id", async (req, res) => {
	const user = actor(res);
	const id = z.uuid().parse(req.params.id);
	const request = z.uuid().parse(req.get("Idempotency-Key"));
	const { version, action } = z
		.object({
			version: z.number().int().positive(),
			action: z.enum(["trash", "restore"]),
		})
		.strict()
		.parse(req.body);
	const result = await db.$transaction(async (tx) => {
		const row = await tx.item.findFirst({
			where: {
				id,
				author: user.id,
				accountId: null,
				external: null,
				kind: { in: [...recoverable] },
			},
		});
		ensure(row, 404, "missing");
		const restoring = action === "restore";
		ensure(
			row.version === version && restoring === (row.previousState !== null),
			409,
			"conflict",
		);
		ensure(
			!(await tx.delivery.count({
				where: { itemId: id, state: { in: ["unknown", "running"] } },
			})),
			409,
			"delivery",
		);
		if (restoring && row.parentId)
			ensure(
				await tx.item.findFirst({
					where: { id: row.parentId, previousState: null },
					select: { id: true },
				}),
				409,
				"parent",
			);
		const updated = await tx.item.update({
			where: { id, version },
			data: {
				state: row.previousState ?? "cancelled",
				previousState: restoring ? null : row.state,
				version: { increment: 1 },
			},
			select: { version: true },
		});
		await tx.alert.deleteMany({ where: { itemId: id, type: "24h" } });
		await tx.alert.updateMany({ where: { itemId: id }, data: { read: true } });
		await tx.audit.create({
			data: { userId: user.id, request, target: id, action },
		});
		return {
			version: updated.version,
			shared: row.scope === "shared" || !!row.viewerId,
		};
	});
	changes.emit("changed", result.shared ? undefined : user.id);
	res.json({ version: result.version });
});
