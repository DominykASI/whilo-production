// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";

const sent: Array<{ url: string; init?: RequestInit }> = [];

vi.stubGlobal("fetch", async (input: unknown, init?: RequestInit) => {
  sent.push({ url: String(input), init });
  return new Response("{}", { status: 200 });
});

async function load() {
  vi.resetModules();
  return import("./error-report");
}

afterEach(() => {
  vi.unstubAllEnvs();
  sent.length = 0;
});

describe("error reporting env gating", () => {
  it("is a no-op without a DSN: nothing is sent and no listeners attach", async () => {
    vi.stubEnv("VITE_BETTERSTACK_DSN", "");
    vi.stubEnv("VITE_SENTRY_DSN", "");
    const { reportError, initErrorReporting } = await load();
    initErrorReporting();
    reportError(new Error("boom"), { where: "test" });
    window.dispatchEvent(new ErrorEvent("error", { error: new Error("boom") }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(sent).toEqual([]);
  });

  it("posts a Sentry envelope to the DSN's envelope endpoint when configured", async () => {
    vi.stubEnv("VITE_BETTERSTACK_DSN", "https://abc123@errors.betterstack.com/424242");
    const { reportError } = await load();
    reportError(new Error("boom"), { where: "boundary:page" });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe("https://errors.betterstack.com/api/424242/envelope/");
    const headers = sent[0].init?.headers as Record<string, string>;
    expect(headers["content-type"]).toBe("application/x-sentry-envelope");
    expect(headers["x-sentry-auth"]).toContain("sentry_key=abc123");
    const [header, itemHeader, payload] = String(sent[0].init?.body).split("\n");
    expect(JSON.parse(header).event_id).toBeTruthy();
    expect(JSON.parse(itemHeader)).toEqual({ type: "event" });
    const event = JSON.parse(payload);
    expect(event.platform).toBe("javascript");
    expect(event.exception.values[0].value).toBe("boom");
    expect(event.tags.where).toBe("boundary:page");
  });
});
