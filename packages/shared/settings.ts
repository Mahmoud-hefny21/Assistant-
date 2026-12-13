import { z } from "zod";
const short = z.string().trim().max(180);
const language = z.enum(["ar", "en"]);
export const profile = z
	.object({
		name: short.min(1),
		title: short,
		phone: z.union([z.literal(""), z.string().regex(/^\+[1-9]\d{6,14}$/)]),
		gmail: z.union([z.literal(""), z.email()]),
		language,
		reminders: z.boolean(),
		photo: z
			.string()
			.max(85000)
			.regex(/^(data:image\/(?:png|webp|jpeg);base64,[a-zA-Z0-9+/=]+)?$/),
	})
	.strict();
export const setup = z
	.object({
		company: short,
		industry: short,
		country: short,
		timezone: short.refine((s) =>
			Intl.supportedValuesOf("timeZone").includes(s),
		),
		contact: short,
		logo: profile.shape.photo,
		owner: profile,
		ownerEmail: z.union([z.email(), z.literal("")]),
		language,
		model: short,
		daily: z.number().int().min(0).max(500),
		paused: z.boolean(),
		step: z.number().int().min(0).max(5),
	})
	.strict();
export type Setup = z.infer<typeof setup>;
export const initial: Setup = {
	company: "",
	industry: "",
	country: "UAE",
	timezone: "Asia/Dubai",
	contact: "",
	logo: "",
	owner: {
		name: "Owner",
		title: "",
		phone: "",
		gmail: "",
		language: "en",
		reminders: true,
		photo: "",
	},
	ownerEmail: "",
	language: "en",
	model: "",
	daily: 0,
	paused: true,
	step: 0,
};
