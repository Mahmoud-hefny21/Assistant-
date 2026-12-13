import { test, expect } from "vitest";
import { once } from "node:events";
import { app } from "../apps/api/src/app.ts";
test("public health and safe API defaults", async () => {
	const server = app.listen(0, "127.0.0.1");
	try {
		await once(server, "listening");
		const base =
			"http://127.0.0.1:" +
			(server.address() as { port: number }).port +
			"/api/v1/";
		const r = await fetch(base + "live");
		expect(await r.json()).toEqual({ alive: true });
		expect(r.headers.get("cache-control")).toBe("no-store");
		expect((await fetch(base + "unknown")).status).toBe(401);
	} finally {
		server.close();
	}
});
