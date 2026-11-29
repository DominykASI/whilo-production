import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Connect, Plugin } from "vite";
import { configDefaults, defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { DurationSequencer } from "./scripts/testing/duration-sequencer.ts";
import { hostE2eOnly, portableE2eFiles } from "./scripts/testing/host-e2e.ts";
import { hostTimeout } from "./server/testing/host-timeout.ts";

// The About dialog's version, inlined at build time: the preload bridge is
// absent in dev.
const { version } = JSON.parse(
  readFileSync(fileURLToPath(new URL("./package.json", import.meta.url)), "utf8"),
) as { version: string };

const root = fileURLToPath(new URL(".", import.meta.url));
const workers = Number(process.env.WHILO_VITEST_WORKERS) || 1;
const page = (file: string) => fileURLToPath(new URL(file, import.meta.url));

/** The window's rail of places loads /rail: rail.html, its own small page, in development as from the server. /pricing is
 * the public marketing page: pricing.html, served by the same bundle. */
function railPage(): Plugin {
  const rewrite: Connect.NextHandleFunction = (req, _res, next) => {
    if (req.url === "/rail" || req.url?.startsWith("/rail?")) req.url = `/rail.html${req.url.slice("/rail".length)}`;
    if (req.url === "/pricing" || req.url?.startsWith("/pricing?")) req.url = `/pricing.html${req.url.slice("/pricing".length)}`;
    next();
  };
  return {
    name: "rail-page",
    configureServer: (server) => void server.middlewares.use(rewrite),
    configurePreviewServer: (server) => void server.middlewares.use(rewrite),
  };
}

const include = [
  "evals/**/*.test.ts",
  "server/**/*.test.ts",
  "electron/**/*.test.mjs",
  "src/**/*.test.ts",
  "shared/**/*.test.ts",
  "companion/**/*.test.ts",
  "enterprise/**/*.test.ts",
  "connector/**/*.test.ts",
  "scripts/**/*.test.mjs",
  "scripts/**/*.test.ts",
];

// An edge proxy can mount the app under a sub-path (VITE_BASE_PATH=/app -> "/app/");
// the server keeps serving root paths, so only emitted asset URLs carry the prefix.
const viteBase = process.env.VITE_BASE_PATH?.trim();
const base = !viteBase || viteBase === "/" ? "/" : viteBase.endsWith("/") ? viteBase : `${viteBase}/`;

export default defineConfig({
  base,
  plugins: [react(), tailwindcss(), railPage()],
  build: {
    rollupOptions: { input: { index: page("./index.html"), rail: page("./rail.html"), pricing: page("./pricing.html") } },
  },
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  // Pre-bundled by esbuild once at server start, then reused from node_modules/.vite on later boots. Without this the
  // optimizer discovers ag-grid, vega, codemirror, mermaid and novnc only when a screen first imports them, which
  // re-crawls and re-optimizes mid-session and reloads the page each time it happens.
  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "react-dom/client",
      "lucide-react",
      "clsx",
      "tailwind-merge",
      "@xyflow/react",
      "ag-grid-community",
      "ag-grid-react",
      "vega",
      "vega-embed",
      "vega-lite",
      "codemirror",
      "@codemirror/state",
      "@codemirror/language",
      "@codemirror/lang-sql",
      "@novnc/novnc",
      "papaparse",
      "zod",
      "jose",
      "qrcode.react",
      "react-markdown",
      "remark-gfm",
      "katex",
      // The app imports shiki by subpath (src/components/CodeBlock.tsx). Bare
      // "shiki" resolves to dist/index.mjs, which re-exports every grammar, so
      // pre-bundling it would pull the whole all-language bundle for nothing.
      "shiki/core",
      "shiki/engine/javascript",
      "mermaid",
      "croner",
      "yaml",
      "@tanstack/react-virtual",
    ],
  },
  test: {
    environment: "node",
    include,
    // WHILO_VITEST_E2E=host (CI's Windows and macOS shards) leaves the e2e files that run on Linux only.
    exclude: [...configDefaults.exclude, ...(hostE2eOnly() ? portableE2eFiles(root, include) : [])],
    setupFiles: ["server/testing/setup.ts", "src/testing/all-locales.ts"],
    // One file at a time by default: the suite spawns fake provider CLIs and real
    // harness servers, which a laptop feels. CI sets its runner's count (scripts/ci-scope.mjs).
    fileParallelism: workers > 1,
    maxWorkers: workers,
    // --shard splits the files by recorded CI seconds, not count
    sequence: { sequencer: DurationSequencer },
    // Known flakes in scripts/testing/ci-retry-list.json get two retries in
    // CI only, each reported.
    runner: "./scripts/testing/ci-retry-runner.ts",
    // Doubled on Windows, whose runners are about 1.45x slower.
    testTimeout: hostTimeout(20_000),
    hookTimeout: hostTimeout(30_000),
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    // IPv4 explicitly — a bare ::1 bind makes localhost a coin-flip for
    // clients that resolve IPv4 first
    host: "127.0.0.1",
    port: Number(process.env.WHILO_UI_PORT) || 5199,
    // packager output lands inside the repo — its HTML files must never
    // trigger dev full-page reloads
    watch: {
      ignored: ["**/release/**", "**/build/**", "**/dist/**", "**/electron/resources/**"],
    },
    // Transformed and cached before the first request lands, so a cold boot
    // does not wait on a transform waterfall between main.tsx and App.tsx.
    warmup: {
      clientFiles: ["./src/main.tsx", "./src/App.tsx"],
    },
    // the harness server owns every provider process; the app only ever
    // talks to /api — clients hold no transports
    proxy: {
      "/api": {
        ws: true,
        target: `http://127.0.0.1:${process.env.WHILO_PORT || process.env.OGB_PORT || 8799}`,
      },
      "/.well-known/whilo/environment": {
        target: `http://127.0.0.1:${process.env.WHILO_PORT || process.env.OGB_PORT || 8799}`,
      },
    },
  },
});
