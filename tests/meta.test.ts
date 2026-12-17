import { test, expect, vi } from "vitest";
import { randomUUID, createHmac } from "node:crypto";
import { once } from "node:events";
import { db } from "../apps/api/src/db.ts";
import { app } from "../apps/api/src/app.ts";
import { preview } from "../packages/shared/import.ts";
test("export dates and multiline source preserved", () => {
	const source = "31/01/2026, 3:15 PM - Sara: hello\nمرحبا";
	expect(preview(source, false)[0]).toEqual({
		stamp: "2026-01-31T11:15:00.000Z",
		sender: "Sara",
		body: "hello\nمرحبا",
		original: source,
	});
	expect(() => preview(source, true)).toThrow("date");
	expect(() => preview("no header", false)).toThrow();
});
test("official webhook challenge, signature rejection and replay dedup", async () => {
	const server = app.listen(0, "127.0.0.1");
	try {
		await once(server, "listening");
		const url =
			"http://127.0.0.1:" +
			(server.address() as { port: number }).port +
			"/api/v1/meta/webhook";
		const secret = randomUUID();
		vi.stubEnv("META_APPROVED", "yes");
		vi.stubEnv("META_APP_SECRET", secret);
		vi.stubEnv("META_VERIFY_TOKEN", "synthetic");
		vi.stubEnv("META_PHONE_ID", "12345678");
		vi.stubEnv("META_BUSINESS_ID", "33333333");
		const owner = await db.user.upsert({
			where: { role: "owner" },
			create: { name: "Owner", role: "owner", email: "owner@example.test" },
			update: {},
		});
		const a = await db.account.create({
			data: {
				provider: "meta",
				address: "12345678",
				userId: owner.id,
				status: "authorized",
				secret: "fixture",
			},
		});
		expect(
			await (
				await fetch(
					url +
						"?hub.mode=subscribe&hub.verify_token=synthetic&hub.challenge=ok",
				)
			).text(),
		).toBe("ok");
		expect(
			(
				await fetch(
					url + "?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=ok",
				)
			).status,
		).toBe(403);
		const body = JSON.stringify({
			object: "whatsapp_business_account",
			entry: [
				{
					id: "33333333",
					changes: [
						{
							field: "messages",
							value: {
								metadata: { phone_number_id: a.address },
								messages: [
									{
										id: "unique",
										timestamp: "1760000000",
										from: "10000000",
										type: "text",
										text: { body: "hello" },
									},
								],
							},
						},
					],
				},
			],
		});
		const post = (sig: string) =>
			fetch(url, {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"X-Hub-Signature-256": sig,
				},
				body,
			});
		expect((await post("invalid")).status).toBe(403);
		for (let i = 0; i < 2; i++)
			expect(
				(
					await post(
						"sha256=" + createHmac("sha256", secret).update(body).digest("hex"),
					)
				).status,
			).toBe(200);
		expect(
			await db.item.count({ where: { accountId: a.id, scope: "private" } }),
		).toBe(1);
	} finally {
		server.close();
		vi.unstubAllEnvs();
	}
});
