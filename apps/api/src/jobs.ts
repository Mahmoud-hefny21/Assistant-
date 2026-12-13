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
		await remind();
		await drain();
	});
	await boss.schedule("reminders", "* * * * *");
	return boss;
}
