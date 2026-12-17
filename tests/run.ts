import EmbeddedPostgres from "embedded-postgres";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
const password = randomUUID();
const port = 55439;
const directory = resolve(".local", randomUUID());
const win = process.platform === "win32";
const ctl = resolve(
	"node_modules/@embedded-postgres/windows-x64/native/bin/pg_ctl.exe",
);
mkdirSync(".local", { recursive: true });
const pg = new EmbeddedPostgres({
	databaseDir: directory,
	user: "postgres",
	password,
	port,
	initdbFlags: ["--encoding=UTF8", "--locale=C"],
	persistent: false,
	authMethod: "scram-sha-256",
	onLog: (message) => {
		if (String(message).includes("FATAL")) console.error(message);
	},
});
process.env.DATABASE_URL = `postgresql://postgres:${password}@127.0.0.1:${port}/postgres`;
process.env.DIRECT_URL = process.env.DATABASE_URL;
process.env.BASE_URL = "http://127.0.0.1:3117";
process.env.ADMIN_EMAIL = "admin@example.test";
process.env.GEMINI_PRIVACY_APPROVED = "no";
process.env.GEMINI_FREE_PROJECT_VERIFIED = "no";
process.env.CLAUDE_BILLING_APPROVED = "no";
process.env.GROK_BILLING_APPROVED = "no";
process.env.PUSH_APPROVED = "no";
process.env.JOBS = "off";
process.env.FILE_ROOT = resolve(".local", "test-files");
process.env.SESSION_SECRET = randomUUID();
function run(script: string, ...args: string[]) {
	execFileSync(process.execPath, [script, ...args], { stdio: "inherit" });
}
await pg.initialise();
if (win)
	execFileSync(
		ctl,
		[
			"start",
			"-D",
			directory,
			"-o",
			"-p " + port + " -h 127.0.0.1",
			"-l",
			resolve(directory, "test.log"),
			"-w",
		],
		{ stdio: "inherit" },
	);
else await pg.start();
try {
	run("node_modules/prisma/build/index.js", "migrate", "deploy");
	run("node_modules/prisma/build/index.js", "migrate", "deploy");
	if (process.argv.includes("browser")) {
		run("node_modules/@playwright/test/cli.js", "test");
		// screenshots only matter when a run fails (run() throws before this)
		rmSync("test-results", { recursive: true, force: true });
	} else run("node_modules/vitest/vitest.mjs", "run");
} finally {
	if (win) {
		execFileSync(ctl, ["stop", "-D", directory, "-m", "fast", "-w"], {
			stdio: "inherit",
		});
		if (directory.startsWith(resolve(".local") + "\\"))
			rmSync(directory, { recursive: true, maxRetries: 3 });
	} else await pg.stop();
}
