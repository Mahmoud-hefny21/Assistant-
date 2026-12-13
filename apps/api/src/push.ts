import { Router } from "express";
import { z } from "zod";
import { db } from "./db.ts";
import { actor, ensure } from "./auth.ts";
import { visible } from "./records.ts";
export const push = Router();
const configured = () =>
	!!(
		z.uuidv4().safeParse(process.env.ONESIGNAL_APP_ID).success &&
		process.env.ONESIGNAL_API_KEY &&
		process.env.PUSH_APPROVED === "yes"
	);
push.get("/push", (_req, res) =>
	res.json({ appId: configured() ? process.env.ONESIGNAL_APP_ID : null }),
);
push.post("/push", async (req, res) => {
	const user = actor(res);
	ensure(configured(), 503, "configuration");
	const { id, action } = z
		.object({
			id: z.uuid(),
			action: z.enum(["subscribe", "unsubscribe", "test"]),
		})
		.parse(req.body);
	if (action === "subscribe")
		await db.device.upsert({
			where: { id },
			create: { id, userId: user.id },
			update: { userId: user.id },
		});
	if (action === "unsubscribe")
		await db.device.deleteMany({ where: { id, userId: user.id } });
	if (action === "test") {
		ensure(await db.device.findFirst({ where: { id, userId: user.id } }));
		await notify([id], z.uuid().parse(req.get("Idempotency-Key")));
	}
	res.json({ ok: true });
});
export async function notify(ids: string[], key: string) {
	ensure(configured(), 503, "configuration");
	const icon = process.env.BASE_URL?.startsWith("https://")
		? new URL("/onesignal-icon.png", process.env.BASE_URL).href
		: undefined;
	const response = await fetch(
		"https://api.onesignal.com/notifications?c=push",
		{
			method: "POST",
			headers: {
				Authorization: "Key " + process.env.ONESIGNAL_API_KEY,
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				app_id: process.env.ONESIGNAL_APP_ID,
				include_subscription_ids: ids,
				idempotency_key: key,
				chrome_web_icon: icon,
				firefox_icon: icon,
				contents: {
					en: "Open your workspace for an update.",
					ar: "افتح مساحة العمل للاطلاع على تحديث.",
				},
				url: process.env.BASE_URL + "/#alerts",
			}),
			signal: AbortSignal.timeout(10000),
		},
	);
	ensure(response.ok && (await response.json()).id, 502, "provider");
}
export async function drain() {
	if (!configured()) return;
	for (const user of await db.user.findMany({ include: { devices: true } })) {
		if (!user.devices.length) continue;
		const recent = new Date(Date.now() - 3600000);
		const alert = await db.alert.findFirst({
			where: {
				userId: user.id,
				item: visible(user),
				read: false,
				pushed: false,
				created: { gt: recent },
			},
			orderBy: { created: "desc" },
		});
		if (!alert) continue;
		await notify(
			user.devices.map((d) => d.id),
			alert.id,
		);
		await db.alert.updateMany({
			where: {
				userId: user.id,
				created: { lte: alert.created },
				pushed: false,
			},
			data: { pushed: true },
		});
	}
}
