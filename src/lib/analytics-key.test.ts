// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";

const ph = vi.hoisted(() => ({ loads: 0, inits: [] as unknown[] }));

vi.mock("posthog-js", () => ({
  default: {
    init: (...args: unknown[]) => void ph.inits.push(args),
    has_opted_out_capturing: () => false,
    opt_in_capturing: () => {},
    opt_out_capturing: () => {},
    register: () => {},
    unregister: () => {},
    capture: () => {},
  },
}));

async function loadAnalytics() {
  vi.resetModules();
  return import("./analytics");
}

afterEach(() => {
  vi.unstubAllEnvs();
  ph.loads = 0;
  ph.inits.length = 0;
  localStorage.clear();
});

describe("analytics env gating", () => {
  it("is a no-op when VITE_POSTHOG_KEY is 'off': posthog-js never loads, init never runs", async () => {
    vi.stubEnv("VITE_POSTHOG_KEY", "off");
    const { initAnalytics, track } = await loadAnalytics();
    await initAnalytics();
    track("anything");
    expect(ph.inits).toEqual([]);
    expect(ph.loads).toBe(0);
  });

  it("honours the opt-out key even with a valid key", async () => {
    vi.stubEnv("VITE_POSTHOG_KEY", "phc_test");
    localStorage.setItem("whilo-analytics-opt-out", "1");
    const { initAnalytics, analyticsEnabled } = await loadAnalytics();
    expect(analyticsEnabled()).toBe(false);
    await initAnalytics();
    expect(ph.inits).toEqual([]);
  });
});
