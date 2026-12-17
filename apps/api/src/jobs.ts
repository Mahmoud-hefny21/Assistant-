import { PgBoss } from "pg-boss";
import { db } from "./db.ts";
import { visible } from "./records.ts";
import { changes } from "./live.ts";
export async function remind(now = new Date()) {
	const users = await db.user.findMany();
	for (const user of users) {
		if ((user.profile as { reminders?: boolean }).reminders === false) continue;
		const events = await db.item.findMany({
			where: {
				...visible(user),
				kind: "event",
				state: "open",
				start: { gt: now, lte: new Date(+now + 86400000) },
				alerts: { none: { userId: user.id, type: "24h" } },
			},
			take: 100,
			select: { id: true, version: true },
		});
		if (!events.length) continue;
		await db.$transaction(async (tx) => {
			for (const e of events) {
				const locked = await tx.$queryRaw<
					{ id: string }[]
				>`SELECT id FROM "Item" WHERE id=${e.id}::uuid AND version=${e.version} FOR UPDATE`;
				if (locked.length)
					await tx.alert.createMany({
						data: [
							{
								userId: user.id,
								itemId: e.id,
								type: "24h",
								version: e.version,
							},
						],
						skipDuplicates: true,
					});
			}
		});
		changes.emit("changed", user.id);
	}
}
import { drain } from "./push.ts";
import { accountAction } from "./google.ts";
import { lease } from "./runner.ts";
import { autoAnalyze } from "./ai.ts";

// Vercel runs this every 15 minutes, so one run must catch every account up, not one page of one.
export async function tick(budget = 150000, run = accountAction) {
	const stop = Date.now() + budget;
	const failed = new Set<string>(),
		ran = new Set<string>();
	await lease("background", async () => {
		await remind();
		await drain();
		while (Date.now() < stop) {
			const due = await db.$queryRaw<
				{ id: string }[]
			>`SELECT a.id FROM "Account" a LEFT JOIN "Runner" r ON r.key='account:'||a.id::text WHERE a.automatic AND a.secret<>'' AND NOT (a.id = ANY(${[...failed]}::uuid[])) AND (a.status='more' OR NOT (a.id = ANY(${[...ran]}::uuid[]))) AND a.provider IN ('gmail','calendar') AND (r."until" IS NULL OR r."until"<=now()) AND (r.finished IS NULL OR r.finished<=now()- CASE WHEN a.status='error' THEN interval '30 minutes' WHEN a.status='more' THEN interval '0 seconds' ELSE interval '5 minutes' END) ORDER BY r.finished NULLS FIRST,a.id LIMIT 1`;
			if (!due.length) break;
			const account = await db.account.findUnique({
				where: { id: due[0].id },
				include: { user: true },
			});
			if (!account?.automatic) break;
			// Within one run only unfinished pages repeat, and a failure never repeats; don't rely on clocks for that.
			ran.add(account.id);
			await run(account.id, account.user, "automatic").catch(() =>
				failed.add(account.id),
			);
		}
		await autoAnalyze(stop);
	});
}
export async function startJobs() {
	const connection = {
		connectionString: process.env.DIRECT_URL || process.env.DATABASE_URL,
		enableChannelBinding: true,
		max: 2,
	};
	const boss = new PgBoss(connection);
	boss.on("error", () => console.error("Reminder worker error"));
	await boss.start();
	await boss.createQueue("reminders", { retryLimit: 3, retryBackoff: true });
	await boss.work("reminders", async () => {
		await tick();
	});
	await boss.schedule("reminders", "* * * * *");
	return boss;
}
