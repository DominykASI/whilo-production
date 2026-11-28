// Pure-logic tests in `shared/` and route/lib tests in `server/` do not need a DOM or the app's locale packs,
// which read `node:fs` and fail under happy-dom. This config runs them in Node with no setup file.
import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["shared/**/*.test.ts", "server/**/*.test.ts"],
    exclude: ["**/node_modules/**", "**/ci-retry-runner*"],
    globals: false,
  },
});