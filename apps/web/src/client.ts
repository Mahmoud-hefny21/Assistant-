import type { Setup } from "../../../packages/shared/settings";
export type Me = {
	id: string;
	name: string;
	role: "owner" | "admin";
	email: string;
	profile: Setup["owner"];
	config?: Setup;
	geminiPrivacyApproved?: boolean;
	version: number;
	poll?: boolean;
	push: string | null;
	company: string;
	logo: string;
	timezone: string;
	people: { id: string; name: string; role: string }[];
};
// Times show in the viewer's own zone (admin and owner may sit in different countries).
// The company zone (me.timezone) only defines all-day events, booking hours and Claude's default.
export const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
// The same moment on the company's clock, or "" when it reads the same here.
export function there(iso: string, company: string, lang: string) {
	const read = (timeZone: string, options: Intl.DateTimeFormatOptions) =>
		new Date(iso).toLocaleString(lang, { timeZone, ...options });
	const clock = { hour: "numeric", minute: "2-digit" } as const;
	const sameDay =
		read(here, { day: "numeric" }) === read(company, { day: "numeric" });
	if (sameDay && read(here, clock) === read(company, clock)) return "";
	const city = company.split("/").pop()!.replaceAll("_", " ");
	return `${city} ${read(company, sameDay ? clock : { weekday: "short", ...clock })}`;
}
export type T = (en: string, ar: string) => string;
// A tab opened before a deploy runs old code: reload it, at most once a minute so a real fault can't loop.
export function outdated() {
	if (Date.now() - Number(sessionStorage.reloaded || 0) < 60000) return;
	sessionStorage.reloaded = Date.now();
	location.reload();
}
let identity: string | undefined;
export async function request<T = unknown>(
	path: string,
	body?: unknown,
	method = body ? "POST" : "GET",
): Promise<T> {
	const response = await fetch("/api/v1/" + path, {
		method,
		headers: {
			"Content-Type": "application/json",
			"X-Workspace": "1",
			...(identity ? { "X-Identity": identity } : {}),
			"Idempotency-Key": crypto.randomUUID(),
		},
		body: body ? JSON.stringify(body) : undefined,
	});
	const data = await response.json();
	if (response.ok && path === "me") {
		if (identity && identity !== data.id) {
			location.replace("/");
			throw Error("identity");
		}
		identity = data.id;
	}
	if (!response.ok) {
		if (response.status === 401 && path !== "me") location.replace("/");
		if (response.status === 404 && data.error === "route") outdated();
		throw Error(data.error);
	}
	return data;
}
