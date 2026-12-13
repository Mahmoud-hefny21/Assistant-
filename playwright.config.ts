import { defineConfig } from "@playwright/test";
export default defineConfig({
	testDir: "tests",
	testMatch: "*.spec.ts",
	workers: 1,
	timeout: 90000,
	use: {
		baseURL: process.env.BASE_URL,
		channel: process.env.CI ? undefined : "chrome",
	},
	webServer: {
		command: "npm start",
		url: "http://127.0.0.1:3117/api/v1/live",
		env: { PORT: "3117" },
	},
});
