import { defineConfig } from "vitest/config";

// A local config stops Vitest from picking up configs in parent folders.
export default defineConfig({
	test: { include: ["**/*.test.ts"], exclude: ["node_modules", ".next"] },
});
