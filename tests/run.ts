import EmbeddedPostgres from "embedded-postgres";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
const password = randomUUID();
const port = 55439;
mkdirSync(".local", { recursive: true });
const pg = new EmbeddedPostgres({
	databaseDir: resolve(".local", randomUUID()),
	user: "postgres",
	password,
	port,
	initdbFlags: ["--encoding=UTF8", "--locale=C"],
	persistent: false,
	authMethod: "scram-sha-256",
	onLog: () => {},
});
process.env.DATABASE_URL = `postgresql://postgres:${password}@127.0.0.1:${port}/postgres`;
process.env.DIRECT_URL = process.env.DATABASE_URL;
process.env.BASE_URL = "http://127.0.0.1:3117";
process.env.ADMIN_EMAIL = "admin@example.test";
process.env.FILE_ROOT = resolve(".local", "test-files");
process.env.SESSION_SECRET = randomUUID();
function run(script: string, ...args: string[]) {
	execFileSync(process.execPath, [script, ...args], { stdio: "inherit" });
}
await pg.initialise();
await pg.start();
try {
	run("node_modules/prisma/build/index.js", "migrate", "deploy");
	run("node_modules/prisma/build/index.js", "migrate", "deploy");
	if (process.argv.includes("browser"))
		run("node_modules/@playwright/test/cli.js", "test");
	else run("node_modules/vitest/vitest.mjs", "run");
} finally {
	await pg.stop();
}
