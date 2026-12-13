import { Router } from "express";
import { z } from "zod";
import { actor, hash, Failure } from "./auth.ts";
import { db } from "./db.ts";
import { normalize } from "../../../packages/shared/records.ts";
import { preview } from "../../../packages/shared/import.ts";
import { changes } from "./live.ts";
export const chat = Router();
chat.post("/import", async (req, res) => {
	const u = actor(res);
	const { text, label, mdy, shared } = z
		.object({
			text: z.string().min(1).max(100000),
			label: z.string().trim().min(1).max(90),
			mdy: z.boolean(),
			shared: z.boolean(),
		})
		.strict()
		.parse(req.body);
	let rows: ReturnType<typeof preview>;
	try {
		rows = preview(text, mdy);
	} catch {
		throw new Failure(400, "format");
	}
	const scope = shared
		? ("shared" as const)
		: u.role === "owner"
			? ("private" as const)
			: ("internal" as const);
	const seen = new Map<string, number>();
	const data = rows.map((r) => {
		const key = hash(
			JSON.stringify([u.id, scope, label, r.stamp, r.original.trimEnd()]),
		);
		const n = seen.get(key) || 0;
		seen.set(key, n + 1);
		return {
			kind: "message" as const,
			scope,
			author: u.id,
			title: label + " · " + r.sender,
			body: r.body,
			sourceAt: r.stamp,
			digest: hash(key + ":" + n),
			search: normalize(label + " " + r.sender + " " + r.body),
			meta: {
				channel: "WhatsApp export",
				label,
				original: r.original,
				sender: r.sender,
			},
		};
	});
	const [result] = await db.$transaction([
		db.item.createMany({ data, skipDuplicates: true }),
		db.audit.create({
			data: {
				userId: u.id,
				target: hash(text),
				action: "import",
				request: z.uuid().parse(req.get("Idempotency-Key")),
			},
		}),
	]);
	changes.emit("changed", shared ? undefined : u.id);
	res.json(result);
});
