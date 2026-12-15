import { z } from "zod";
import { ensure, Failure } from "./auth.ts";
import {
	providers,
	type Provider,
} from "../../../packages/shared/providers.ts";
export function eligibility(key: Provider) {
	const env = process.env;
	if (key === "gemini")
		return {
			enabled:
				!!env.GEMINI_API_KEY && env.GEMINI_FREE_PROJECT_VERIFIED === "yes",
			privacy: env.GEMINI_PRIVACY_APPROVED === "yes",
		};
	const p = key.toUpperCase();
	return {
		enabled:
			!!env[key === "claude" ? "ANTHROPIC_API_KEY" : "XAI_API_KEY"] &&
			env[p + "_BILLING_APPROVED"] === "yes",
		privacy: env[p + "_PRIVACY_APPROVED"] === "yes",
	};
}
export function authorizeProvider(
	key: Provider,
	real: boolean,
	confirmed: boolean,
) {
	const gate = eligibility(key);
	ensure(gate.enabled, 403, "paused");
	if (key !== "gemini") ensure(confirmed, 403, "payment_confirmation");
	if (real) ensure(gate.privacy, 403, "privacy");
}
const usage = z.object({
	input_tokens: z.number().int().nonnegative(),
	output_tokens: z.number().int().nonnegative(),
});
const textBlock = z.object({ type: z.string(), text: z.string().optional() });
export function parseReply(key: "claude" | "grok", raw: unknown) {
	const { input_tokens: input, output_tokens: output } = usage.parse(
		z.object({ usage }).parse(raw).usage,
	);
	const text =
		key === "claude"
			? z
					.object({
						stop_reason: z.literal("end_turn"),
						content: z.array(textBlock),
					})
					.parse(raw)
					.content.find((b) => b.type === "text")?.text
			: z
					.object({
						status: z.literal("completed"),
						output: z.array(
							z.object({
								type: z.string(),
								content: z.array(textBlock).optional(),
							}),
						),
					})
					.parse(raw)
					.output.find((b) => b.type === "message")
					?.content?.find((b) => b.type === "output_text")?.text;
	ensure(text, 502, "provider");
	return { text, input, output, tokens: input + output };
}
export async function paidRequest(
	key: "claude" | "grok",
	prompt: string,
	source: object,
	confirmed: boolean,
	real: boolean,
) {
	authorizeProvider(key, real, confirmed);
	const claude = key === "claude";
	const model = providers[key].model;
	const content = JSON.stringify(source);
	const response = await fetch(
		claude
			? "https://api.anthropic.com/v1/messages"
			: "https://api.x.ai/v1/responses",
		{
			method: "POST",
			redirect: "error",
			signal: AbortSignal.timeout(25000),
			headers: {
				"content-type": "application/json",
				...(claude
					? {
							"x-api-key": process.env.ANTHROPIC_API_KEY!,
							"anthropic-version": "2023-06-01",
						}
					: { Authorization: "Bearer " + process.env.XAI_API_KEY }),
			},
			body: JSON.stringify(
				claude
					? {
							model,
							system: prompt,
							messages: [{ role: "user", content }],
							max_tokens: 4000,
							output_config: { effort: "low" },
						}
					: {
							model,
							input: [
								{ role: "system", content: prompt },
								{ role: "user", content },
							],
							store: false,
							max_output_tokens: 1800,
						},
			),
		},
	);
	ensure(response.ok, response.status === 429 ? 429 : 502, "provider");
	// a truncated, refused or malformed reply is a provider failure, not a client error
	try {
		return parseReply(key, await response.json());
	} catch {
		throw new Failure(502, "provider");
	}
}
