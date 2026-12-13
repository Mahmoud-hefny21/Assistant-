import "dotenv/config";
import { app } from "./app.ts";
import { createServer } from "node:http";
import { realtime } from "./live.ts";
import { startJobs } from "./jobs.ts";
import { db } from "./db.ts";
const server = createServer(app);
const io = realtime(server);
const jobs = process.env.JOBS === "on" ? await startJobs() : null;
server.listen(
	Number(process.env.PORT || 6666),
	process.env.BIND_ADDRESS || "127.0.0.1",
);
async function stop() {
	await io.close();
	await jobs?.stop();
	await db.$disconnect();
}
process.once("SIGTERM", stop);
process.once("SIGINT", stop);
