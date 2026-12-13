import { defineConfig } from "vitest/config";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
	plugins: [tailwind()],
	build: { outDir: "dist" },
	test: {
		fileParallelism: false,
		setupFiles: ["tests/isolation.ts"],
		include: ["tests/**/*.test.ts"],
	},
});
