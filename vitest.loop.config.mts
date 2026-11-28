import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "happy-dom",
    include: ["src/**/*.test.{ts,tsx}", "server/**/*.test.ts", "shared/**/*.test.ts"],
    exclude: ["**/node_modules/**", "**/ci-retry-runner*"],
    setupFiles: ["src/testing/all-locales.ts"],
    globals: false,
  },
});
