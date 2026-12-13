import { expect, test } from "vitest";
import { identify, current, hash } from "../apps/api/src/auth.ts";
import { db } from "../apps/api/src/db.ts";
import { randomUUID } from "node:crypto";
import { app } from "../apps/api/src/app.ts";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { vi } from "vitest";

test("parallel login attempts stay browser-bound and cancellation cannot be replayed", async () => {
	vi.stubEnv("GOOGLE_CLIENT_ID", "synthetic");
	vi.stubEnv("GOOGLE_CLIENT_SECRET", "fixture");
	const server = app.listen(0, "127.0.0.1");
	try {
		await once(server, "listening");
		const base =
			"http://127.0.0.1:" + (server.address() as AddressInfo).port + "/api/v1/";
		const get = (path: string, cookie = "") =>
			fetch(base + path, {
				redirect: "manual",
				headers: { cookie, accept: "text/html" },
			});
		const first = await get("login");
		const cookie = first.headers.get("set-cookie")!.split(";")[0];
		const second = await get("login", cookie);
		const latest = second.headers.get("set-cookie")!.split(";")[0];
		const callback = (r: Response) =>
			"callback?error=access_denied&state=" +
			new URL(r.headers.get("location")!).searchParams.get("state");
		const result = async (r: Response, browser: string) =>
			(await get(callback(r), browser)).headers.get("location");
		expect(await result(first, "")).toBe("/?signin=expired");
		expect(await result(first, latest)).toBe("/?signin=cancelled");
		expect(await result(first, latest)).toBe("/?signin=expired");
		expect(await result(second, latest)).toBe("/?signin=cancelled");
	} finally {
		server.close();
		vi.unstubAllEnvs();
	}
});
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
