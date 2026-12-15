export const kinds = [
	"event",
	"task",
	"request",
	"contact",
	"company",
	"project",
	"note",
	"document",
	"message",
	"draft",
	"briefing",
	"fact",
	"proposal",
] as const;
export type Kind = (typeof kinds)[number];
export const recoverable = [
	"task",
	"event",
	"request",
	"document",
	"contact",
	"company",
	"project",
	"note",
	"draft",
] as const;
export type Entry = {
	id: string;
	kind: Kind;
	author: string;
	canTrash?: boolean;
	viewerId: string | null;
	title: string;
	body: string;
	state: string;
	scope: string;
	start: string | null;
	end: string | null;
	priority: number;
	version: number;
	assignee: string | null;
	parentId: string | null;
	updated: string;
	sourceAt: string | null;
	meta: Record<string, string>;
};
export function normalize(s: string) {
	return s
		.normalize("NFKD")
		.replace(/\p{M}|ـ/gu, "")
		.replace(/[إأآ]/g, "ا")
		.replace(/ى/g, "ي")
		.toLowerCase()
		.trim();
}
