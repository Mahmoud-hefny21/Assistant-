import { expect, test } from "vitest";
import { identify, current, hash } from "../apps/api/src/auth.ts";
import { db } from "../apps/api/src/db.ts";
import { randomUUID } from "node:crypto";
test("verified allowlist, immutable binding, expiry and revocation", async () => {
	process.env.GOOGLE_CLIENT_ID = "synthetic";
	const p = {
		email: "admin@example.test",
		sub: "first",
		iss: "accounts.google.com",
		aud: "synthetic",
		email_verified: true,
	};
	for (const bad of [
		{ iss: "other" },
		{ aud: "other" },
		{ email_verified: false },
		{ email: "third@example.test" },
	])
		await expect(identify({ ...p, ...bad })).rejects.toThrow("denied");
	const userId = await identify(p);
	await expect(identify({ ...p, sub: "replacement" })).rejects.toThrow(
		"denied",
	);
	const key = randomUUID(),
		cookie = "__Host-session=" + key;
	await db.session.create({
		data: { userId, hash: hash(key), expires: new Date(Date.now() + 60000) },
	});
	expect((await current(cookie))?.role).toBe("admin");
	await db.session.update({
		where: { hash: hash(key) },
		data: { expires: new Date(0) },
	});
	expect(await current(cookie)).toBeNull();
	await db.session.delete({ where: { hash: hash(key) } });
	expect(await current(cookie)).toBeNull();
});
