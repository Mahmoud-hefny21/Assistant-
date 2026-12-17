import { test, expect, vi } from "vitest";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { app } from "../apps/api/src/app.ts";

test("one address cannot flood sign-in, and large bodies are refused as such", async () => {
	const server = app.listen(0, "127.0.0.1");
	try {
		await once(server, "listening");
		const url =
			"http://127.0.0.1:" +
			(server.address() as { port: number }).port +
			"/api/v1";
		vi.stubEnv("GOOGLE_CLIENT_ID", "id");
		vi.stubEnv("GOOGLE_CLIENT_SECRET", "secret");
		vi.stubEnv("BASE_URL", "http://localhost");
		vi.stubEnv("ADMIN_EMAIL", "admin@example.test");
		const statuses: number[] = [];
		for (let i = 0; i < 21; i++)
			statuses.push(
				(await fetch(url + "/login", { redirect: "manual" })).status,
			);
		expect(statuses.slice(0, 20)).toEqual(Array(20).fill(302));
		expect(statuses[20]).toBe(429);
		const big = await fetch(url + "/book/" + "a".repeat(32), {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ note: "x".repeat(5000) }),
		});
		expect(big.status).toBe(413);
	} finally {
		server.close();
		vi.unstubAllEnvs();
	}
});

test("the static site policy stays strict and allows notification icons", () => {
	const headers = JSON.parse(readFileSync("vercel.json", "utf8")).headers[0]
		.headers as { key: string; value: string }[];
	const csp = headers.find((h) => h.key === "Content-Security-Policy")!.value;
	for (const rule of [
		"default-src 'self'",
		"form-action 'self'",
		"frame-ancestors 'none'",
		"script-src-attr 'none'",
		"img-src 'self' data: https://img.os-content.com",
	])
		expect(csp).toContain(rule);
	expect(csp).not.toContain("unsafe-");
});
