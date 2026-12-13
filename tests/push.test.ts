import { test, expect, vi } from "vitest";
import { notify } from "../apps/api/src/push.ts";
import { randomUUID } from "node:crypto";
test("push fails closed, transport receives only generic copy", async () => {
	const fetcher = vi.fn(async (_url: string, _init: RequestInit) =>
		Response.json({ id: "fixture" }),
	);
	vi.stubGlobal("fetch", fetcher);
	try {
		vi.stubEnv("PUSH_APPROVED", "no");
		await expect(notify([randomUUID()], randomUUID())).rejects.toThrow(
			"configuration",
		);
		expect(fetcher).not.toHaveBeenCalled();
		vi.stubEnv("PUSH_APPROVED", "yes");
		vi.stubEnv("ONESIGNAL_API_KEY", "synthetic");
		vi.stubEnv("ONESIGNAL_APP_ID", randomUUID());
		await notify([randomUUID()], randomUUID());
		const data = JSON.parse(String(fetcher.mock.calls[0][1].body));
		expect(data.contents.en).toBe("Open your workspace for an update.");
		expect(data.url).toMatch(/#alerts$/);
	} finally {
		vi.unstubAllGlobals();
		vi.unstubAllEnvs();
	}
});
