// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ConnectionStatus, probeServerReachable, REACHABILITY_POLL_MS } from "./ConnectionStatus";
import { resetCloudPowerForTests } from "@/lib/cloud-power";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const unreachable = () => Promise.reject(new TypeError("Failed to fetch"));
const answering = () => Promise.resolve(new Response("{}", { status: 200 }));

let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  vi.useFakeTimers();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  resetCloudPowerForTests();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const mount = () => act(() => root.render(createElement(ConnectionStatus)));
const poll = () => act(async () => { await vi.advanceTimersByTimeAsync(REACHABILITY_POLL_MS); });

describe("probeServerReachable", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("counts any answer, even an error status, as reachable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 503 })));
    expect(await probeServerReachable()).toBe(true);
  });

  it("counts a fetch that never completes as unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn(unreachable));
    expect(await probeServerReachable()).toBe(false);
  });
});

describe("ConnectionStatus", () => {
  it("stays quiet on one failed poll, warns after two, and clears on the first answer", async () => {
    const fetchMock = vi.fn<typeof fetch>(unreachable);
    vi.stubGlobal("fetch", fetchMock);
    mount();
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(host.textContent).not.toContain("Can't reach");
    await poll();
    expect(host.textContent).toContain("Can't reach the Whilo app");
    expect(host.querySelector("[data-connection-status='unreachable']")).not.toBeNull();
    fetchMock.mockImplementation(answering);
    await poll();
    expect(host.querySelector("[data-connection-status='unreachable']")).toBeNull();
  });

  it("checks again at once when the person retries", async () => {
    const fetchMock = vi.fn<typeof fetch>(unreachable);
    vi.stubGlobal("fetch", fetchMock);
    mount();
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    await poll();
    const calls = fetchMock.mock.calls.length;
    fetchMock.mockImplementation(answering);
    const retry = [...host.querySelectorAll("button")].find((button) => button.textContent === "Try again");
    act(() => retry?.click());
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(fetchMock.mock.calls.length).toBeGreaterThan(calls);
    expect(host.querySelector("[data-connection-status='unreachable']")).toBeNull();
  });
});
