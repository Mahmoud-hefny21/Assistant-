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
