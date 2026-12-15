import { randomUUID } from "node:crypto";
import { db } from "./db.ts";
import { ensure } from "./auth.ts";

export async function lease(
	key: string,
	action: () => Promise<void>,
	seconds = 300,
) {
	const token = randomUUID();
	const count =
		await db.$executeRaw`INSERT INTO "Runner" ("key","until","token") VALUES (${key},now()+${seconds}*interval '1 second',${token}) ON CONFLICT ("key") DO UPDATE SET "until"=excluded."until", "token"=excluded."token" WHERE "Runner"."until"<=now()`;
	ensure(count, 409, "busy");
	let result = "error";
	try {
		await action();
		result = "ok";
	} finally {
		await db.runner.updateMany({
			where: { key, token },
			data: { finished: new Date(), until: new Date(0), result },
		});
	}
}
