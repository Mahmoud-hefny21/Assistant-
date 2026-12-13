import type { Setup } from "../../../packages/shared/settings";
export type Me = {
	id: string;
	name: string;
	role: "owner" | "admin";
	email: string;
	profile: Setup["owner"];
	config?: Setup;
	version: number;
	company: string;
	logo: string;
	timezone: string;
	people: { id: string; name: string; role: string }[];
};
export type T = (en: string, ar: string) => string;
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
			"Idempotency-Key": crypto.randomUUID(),
		},
		body: body ? JSON.stringify(body) : undefined,
	});
	const data = await response.json();
	if (!response.ok) {
		if (response.status === 401 && path !== "me") location.replace("/");
		throw Error(data.error);
	}
	return data;
}
