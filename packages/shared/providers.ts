export const providers = {
	gemini: { name: "Gemini", model: "", input: 0, output: 0 },
	claude: {
		name: "Claude Haiku 5.5",
		model: "claude-haiku-5-5",
		input: 0.1,
		output: 0.5,
	},
	grok: { name: "Grok 4.7", model: "grok-4.7", input: 2, output: 6 },
} as const;
export type Provider = keyof typeof providers;
export const keys = Object.keys(providers) as Provider[];
export function estimate(key: Provider, input: number, output: number) {
	const rate = providers[key];
	return (input * rate.input + output * rate.output) / 1000000;
}
