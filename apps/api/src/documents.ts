import { Router, raw } from "express";
import { z } from "zod";
import { mkdir, writeFile, readFile, link, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { actor, hash, ensure } from "./auth.ts";
import { db } from "./db.ts";
import { visible } from "./records.ts";
export const documents = Router();
export const root = () => resolve(process.env.FILE_ROOT || ".local/files");
async function authorize(id: string, user: ReturnType<typeof actor>) {
	const item = await db.item.findFirst({
		where: { id: z.uuid().parse(id), kind: "document", ...visible(user) },
	});
	ensure(item, 404, "missing");
	return item;
}
documents.get("/files/:id", async (req, res) => {
	const item = await authorize(req.params.id, actor(res));
	res.json(
		await db.revision.findMany({
			where: { itemId: item.id },
			orderBy: { created: "desc" },
			take: 50,
			omit: { sha: true },
		}),
	);
});
documents.get("/files/:id/:revision", async (req, res) => {
	const item = await authorize(req.params.id, actor(res));
	const revision = await db.revision.findFirst({
		where: { id: z.uuid().parse(req.params.revision), itemId: item.id },
	});
	ensure(revision, 404, "missing");
	const payload = await db.payload.findUnique({ where: { sha: revision.sha } });
	if (!payload && process.env.VERCEL)
		ensure(false, 503, "file_migration_required");
	const bytes = payload
		? Buffer.from(payload.data)
		: await readFile(resolve(root(), item.id, revision.sha));
	ensure(hash(bytes) === revision.sha, 500, "integrity");
	res
		.set({
			"Content-Security-Policy": "sandbox; default-src 'none'",
			"Content-Disposition":
				revision.mime === "text/plain"
					? "inline"
					: 'attachment; filename="document.pdf"',
			"Content-Type": revision.mime,
		})
		.send(bytes);
});
documents.post(
	"/files/:id",
	raw({
		type: ["application/pdf", "text/plain"],
		limit: process.env.VERCEL ? "4mb" : "8mb",
		inflate: false,
	}),
	async (req, res) => {
		const u = actor(res);
		const item = await authorize(String(req.params.id), u);
		ensure(item.scope === "shared" || item.author === u.id);
		const bytes = req.body as Buffer;
		ensure(Buffer.isBuffer(bytes) && bytes.length > 0, 400, "file");
		const mime = req.is("application/pdf") ? "application/pdf" : "text/plain";
		if (mime === "application/pdf")
			ensure(
				bytes.subarray(0, 5).toString() === "%PDF-" &&
					bytes.subarray(-1024).includes("%%EOF"),
				400,
				"file",
			);
		else
			ensure(
				!bytes.includes(0) && Buffer.from(bytes.toString("utf8")).equals(bytes),
				400,
				"file",
			);
		const sha = hash(bytes),
			dir = resolve(root(), item.id);
		if (process.env.VERCEL || process.env.FILE_STORE === "database") {
			await db.payload.upsert({
				where: { sha },
				create: { sha, data: new Uint8Array(bytes) },
				update: {},
			});
		} else {
			await mkdir(dir, { recursive: true, mode: 0o700 });
			const tmp = resolve(dir, randomUUID());
			try {
				await writeFile(tmp, bytes, { mode: 0o600, flag: "wx" });
				try {
					await link(tmp, resolve(dir, sha));
				} catch (e) {
					if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
				}
			} finally {
				await unlink(tmp).catch(() => {});
			}
		}
		const identity = { itemId: item.id, sha };
		const revision = await db.revision.upsert({
			where: { itemId_sha: identity },
			create: { ...identity, bytes: bytes.length, mime },
			update: {},
		});
		res.json({ id: revision.id });
	},
);
