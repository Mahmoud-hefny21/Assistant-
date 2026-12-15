import { test, expect, vi } from "vitest";
import { estimate } from "../packages/shared/providers.ts";
import {
	authorizeProvider,
	paidRequest,
	parseReply,
} from "../apps/api/src/providers.ts";
test("one explicit paid provider only, billing and privacy fail closed", async () => {
	const network = vi.fn();
	vi.stubGlobal("fetch", network);
	try {
		for (const key of ["claude", "grok"] as const) {
			const name = key.toUpperCase();
			vi.stubEnv(
				key === "claude" ? "ANTHROPIC_API_KEY" : "XAI_API_KEY",
				"test",
			);
			vi.stubEnv(name + "_BILLING_APPROVED", "no");
			vi.stubEnv(name + "_PRIVACY_APPROVED", "no");
			await expect(paidRequest(key, "", {}, true, false)).rejects.toThrow(
				"paused",
			);
			vi.stubEnv(name + "_BILLING_APPROVED", "yes");
			expect(() => authorizeProvider(key, false, false)).toThrow(
				"payment_confirmation",
			);
			expect(() => authorizeProvider(key, true, true)).toThrow("privacy");
			expect(network).not.toHaveBeenCalled();
			const usage = { input_tokens: 1000, output_tokens: 300 };
			const message = {
				type: "message",
				content: [
					{ type: key === "claude" ? "text" : "output_text", text: "{}" },
				],
			};
			const raw =
				key === "claude"
					? { ...message, stop_reason: "end_turn", usage }
					: { output: [message], status: "completed", usage };
			network.mockResolvedValueOnce(Response.json(raw));
			const result = await paidRequest(key, "extract", {}, true, false);
			expect(result.tokens).toBe(1300);
			expect(estimate(key, result.input, result.output)).toBe(
				key === "claude" ? 0.00025 : 0.0038,
			);
			expect(network).toHaveBeenCalledTimes(1);
			expect(new URL(network.mock.calls[0][0]).host).toBe(
				key === "claude" ? "api.anthropic.com" : "api.x.ai",
			);
			expect(() =>
				parseReply(key, {
					...raw,
					stop_reason: "max_tokens",
					status: "incomplete",
				}),
			).toThrow();
			network.mockClear();
		}
	} finally {
		vi.unstubAllGlobals();
		vi.unstubAllEnvs();
	}
});
