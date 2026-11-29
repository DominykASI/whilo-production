// A loopback server stands in for both Daytona APIs: /api/* is the management API, /toolbox/* the sandbox toolbox.
import { createServer, type Server } from "node:http";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppConfig } from "./config.ts";

const SANDBOX = "sbx_0123456789abcdef";
const cfg = { daytona: { token: "dtn_test" } } as AppConfig;
const calls: Array<{ method: string; path: string; body: any; authorization?: string }> = [];
let server: Server;
let daytona: typeof import("./daytona.ts");
let tools: typeof import("./cloud-computer-tools.ts");
let files: typeof import("./cloud-computer-files.ts");
let background: typeof import("./cloud-computer-daytona-background.ts");

const json = (res: import("node:http").ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};

beforeAll(async () => {
  server = createServer(async (req, res) => {
    let raw = "";
    for await (const part of req) raw += part;
    const url = new URL(req.url ?? "/", "http://daytona.test");
    const path = url.pathname;
    calls.push({
      method: req.method ?? "GET", path: `${path}${url.search}`,
      body: raw ? (req.headers["content-type"]?.includes("multipart") ? raw.slice(0, 400) : JSON.parse(raw)) : null,
      authorization: req.headers.authorization,
    });
    const authed = req.headers.authorization === "Bearer dtn_test";
    if (!authed && !path.startsWith("/toolbox/")) return json(res, 401, { message: "unauthorized" });
    if (path === "/api/sandbox" && req.method === "GET") {
      if (url.searchParams.get("name")) return json(res, 200, { items: [] });
      return json(res, 200, { items: [{ id: SANDBOX, name: "ogd-test", state: "started" }] });
    }
    if (path === `/api/sandbox/${SANDBOX}` && req.method === "GET") {
      return json(res, 200, { id: SANDBOX, name: "ogd-test", state: "started", toolboxProxyUrl: "" });
    }
    if (path === `/toolbox/${SANDBOX}/computeruse/start` && req.method === "POST") return json(res, 200, {});
    if (path === `/toolbox/${SANDBOX}/computeruse/display/info`) {
      return json(res, 200, { displays: [{ width: 1920, height: 1080, isActive: true }] });
    }
    if (path === `/toolbox/${SANDBOX}/computeruse/screenshot`) {
      return json(res, 200, { screenshot: Buffer.from("PNG").toString("base64"), sizeBytes: 3 });
    }
    if (path === `/toolbox/${SANDBOX}/process/execute` && req.method === "POST") {
      return json(res, 200, { exitCode: 0, result: "hello from sandbox\n" });
    }
    if (path === `/toolbox/${SANDBOX}/process/session` && req.method === "POST") return json(res, 200, {});
    if (/^\/toolbox\/[^/]+\/process\/session\/[^/]+\/exec$/.test(path) && req.method === "POST") {
      return json(res, 200, { cmdId: "cmd_1" });
    }
    if (/^\/toolbox\/[^/]+\/process\/session\/[^/]+\/command\/[^/]+\/logs$/.test(path)) {
      return json(res, 200, { stdout: "done\n", stderr: "" });
    }
    if (/^\/toolbox\/[^/]+\/process\/session\/[^/]+\/command\/[^/]+$/.test(path)) {
      return json(res, 200, { id: "cmd_1", command: "sleep 1", exitCode: 0 });
    }
    if (path === `/toolbox/${SANDBOX}/files/download`) {
      res.writeHead(200, { "content-type": "application/octet-stream" });
      return res.end("a,b\n1,2\n");
    }
    if (path === `/toolbox/${SANDBOX}/files/upload-v2` && req.method === "POST") {
      return json(res, 200, { name: "out.bin", path: "/tmp/out.bin", type: "file" });
    }
    if (path.startsWith(`/toolbox/${SANDBOX}/computeruse/`) && req.method === "POST") return json(res, 200, {});
    json(res, 404, { message: `no route ${req.method} ${path}` });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as { port: number }).port;
  vi.stubEnv("WHILO_DAYTONA_API", `http://127.0.0.1:${port}/api`);
  vi.stubEnv("WHILO_DAYTONA_TOOLBOX", `http://127.0.0.1:${port}/toolbox`);
  vi.resetModules();
  daytona = await import("./daytona.ts");
  tools = await import("./cloud-computer-tools.ts");
  files = await import("./cloud-computer-files.ts");
  background = await import("./cloud-computer-daytona-background.ts");
});

beforeEach(() => { calls.length = 0; });
afterAll(async () => {
  vi.unstubAllEnvs();
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

const tool = async (name: string, args: Record<string, unknown> = {}, folder?: string) =>
  tools.runCloudComputerTool(cfg, SANDBOX, name, args, new AbortController().signal, folder, "daytona");

describe("daytona states", () => {
  it("maps lifecycle and panel states", () => {
    expect(daytona.daytonaTurnLifecycleAction("started")).toBe("attach");
    expect(daytona.daytonaTurnLifecycleAction("stopped")).toBe("wake");
    expect(daytona.daytonaTurnLifecycleAction(null)).toBe("provision");
    expect(daytona.daytonaPanelState("started")).toBe("running");
    expect(daytona.daytonaPanelState("paused")).toBe("stopped");
    expect(daytona.daytonaPanelState("creating")).toBe("creating");
    expect(daytona.daytonaConfigured(cfg)).toBe(true);
    expect(daytona.daytonaConfigured({} as AppConfig)).toBe(false);
  });

  it("verifies a token against the management API", async () => {
    await expect(daytona.verifyDaytonaToken("dtn_test")).resolves.toEqual({ ok: true });
    await expect(daytona.verifyDaytonaToken("dtn_bad")).resolves.toMatchObject({ ok: false, rejected: true });
  });
});

describe("daytona computer tools", () => {
  it("clicks through the toolbox computer-use API with the server's own account", async () => {
    const result = await tool("click", { x: 3, y: 4, button: "right", count: 2 });
    expect(result.isError).not.toBe(true);
    const click = calls.find((call) => call.path === `/toolbox/${SANDBOX}/computeruse/mouse/click`);
    expect(click?.method).toBe("POST");
    expect(click?.authorization).toBe("Bearer dtn_test");
    expect(click?.body).toMatchObject({ button: "right", x: 3, y: 4, clicks: 2, double: true });
  });

  it("reads the display size and types through computer-use", async () => {
    expect(await tool("get_screen_size")).toEqual({ content: [{ type: "text", text: "1920 1080" }] });
    await tool("type_text", { text: "héllo" });
    const typed = calls.find((call) => call.path === `/toolbox/${SANDBOX}/computeruse/keyboard/type`);
    expect(typed?.body).toEqual({ text: "héllo" });
  });

  it("sends a chord to hotkey and a bare key to key", async () => {
    await tool("key_press", { key: "ctrl+l" });
    await tool("key_press", { key: "Return" });
    expect(calls.find((call) => call.path.endsWith("/keyboard/hotkey"))?.body).toEqual({ keys: "ctrl+l" });
    expect(calls.find((call) => call.path.endsWith("/keyboard/key"))?.body).toEqual({ key: "Return" });
  });

  it("runs exec through process/execute and answers screenshots as PNG images", async () => {
    const exec = await tool("exec", { command: "printf hello" });
    const payload = JSON.parse(exec.content[0].type === "text" ? exec.content[0].text : "{}");
    expect(payload).toMatchObject({ ok: true, exitCode: 0 });
    expect(payload.stdout).toContain("hello from sandbox");
    const execute = calls.find((call) => call.path === `/toolbox/${SANDBOX}/process/execute`);
    expect(execute?.body.command).toContain("printf hello");
    expect(execute?.body.command).toContain("exec env -i");

    const shot = await tool("screenshot");
    expect(shot).toEqual({ content: [{ type: "image", mimeType: "image/png", data: Buffer.from("PNG").toString("base64") }] });
  });

  it("opens URLs with xdg-open on the sandbox", async () => {
    const result = await tool("open_url", { url: "https://example.com/?a=1&b=2" });
    expect(result.content[0].type === "text" && result.content[0].text).toContain("Browser launch requested");
    const execute = calls.find((call) => call.path === `/toolbox/${SANDBOX}/process/execute`);
    expect(execute?.body.command).toContain("xdg-open");
    expect(execute?.body.command).toContain("https://example.com/?a=1&b=2");
  });

  it("tracks background commands through process sessions", async () => {
    const started = await tool("exec", { command: "sleep 1", background: true });
    const startedText = started.content[0].type === "text" ? started.content[0].text : "";
    const { processId } = JSON.parse(startedText);
    expect(processId).toMatch(/^bg-\d+-[0-9a-f]{8}$/);
    const status = await tool("exec_status", { process_id: processId, wait_seconds: 0 });
    const statusText = status.content[0].type === "text" ? status.content[0].text : "";
    expect(JSON.parse(statusText)).toMatchObject({ processId, status: "finished", exitCode: 0 });
    expect(JSON.parse(statusText).stdout).toContain("done");
    void background;
  });
});

describe("daytona file copies", () => {
  it("downloads a file from the toolbox into the working folder", async () => {
    const folder = mkdtempSync(join(tmpdir(), "whilo-daytona-"));
    const outcome = await files.copyFromDaytona(cfg, SANDBOX, folder, { path: "/tmp/report.csv" }, new AbortController().signal);
    expect(outcome).toEqual({ path: "report.csv", bytes: 8 });
    expect(readFileSync(join(folder, "report.csv"), "utf8")).toBe("a,b\n1,2\n");
    const download = calls.find((call) => call.path.startsWith(`/toolbox/${SANDBOX}/files/download`));
    expect(download?.authorization).toBe("Bearer dtn_test");
    expect(download?.path).toContain("path=%2Ftmp%2Freport.csv");
  });

  it("uploads a file as multipart to upload-v2", async () => {
    const folder = mkdtempSync(join(tmpdir(), "whilo-daytona-"));
    const { writeFileSync } = await import("node:fs");
    writeFileSync(join(folder, "in.bin"), "payload");
    const outcome = await files.copyToDaytona(cfg, SANDBOX, folder, { from: "in.bin", path: "/tmp/out.bin" }, new AbortController().signal);
    expect(outcome).toEqual({ path: "/tmp/out.bin", bytes: 7 });
    const upload = calls.find((call) => call.path.startsWith(`/toolbox/${SANDBOX}/files/upload-v2`));
    expect(upload?.method).toBe("POST");
    expect(String(upload?.body)).toContain("filename=\"out.bin\"");
    expect(String(upload?.body)).toContain("payload");
  });
});
