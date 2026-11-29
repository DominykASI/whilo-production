// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const f = vi.hoisted(() => ({
  phones: [] as unknown[],
  services: {} as Record<string, unknown>,
  api: vi.fn(),
  open: vi.fn(async () => true),
}));

vi.mock("@/lib/phones", () => ({
  usePhones: () => ({ phase: "ready", phones: f.phones, refresh: vi.fn() }),
}));
vi.mock("@/lib/connected-apps", () => ({
  preloadConnectedApps: vi.fn(async () => ({ services: f.services, authoritative: true })),
  connectorStatusMemory: () => null,
  rememberConnectorStatus: vi.fn(),
}));
vi.mock("@/state/store", () => ({ api: f.api }));
vi.mock("@/lib/connector-oauth", () => ({
  reserveConnectionPage: () => ({ open: f.open, cancel: vi.fn() }),
}));

import { MessageChannels } from "./MessageChannels";
import type { PublicPhone } from "@/lib/phones";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const iphone = (name = "Ada's iPhone"): PublicPhone => ({
  key: "session:one",
  registration: { installId: "i1", name, platform: "ios", appVersion: "1", timeZone: "UTC", capabilities: { messages: "full" } },
  registeredAt: 0,
  seen: 0,
  lastUsedAt: null,
  online: true,
  busy: false,
});

let root: Root;
const mount = async (onPairPhone = vi.fn()) => {
  await act(async () => {
    root.render(createElement(MessageChannels, { onPairPhone }));
  });
  return onPairPhone;
};

beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  f.phones = [];
  f.services = {};
  f.api.mockReset().mockImplementation((path: string) => {
    if (path === "/api/connectors/catalog") return Promise.resolve({ configured: true });
    if (path === "/api/connectors/telegram/authorize") return Promise.resolve({ url: "https://composio.dev/link/telegram" });
    if (path.startsWith("/api/connectors?")) return Promise.resolve({ services: {} });
    return Promise.resolve({});
  });
  f.open.mockClear();
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

describe("MessageChannels", () => {
  it("lists every channel and offers pairing for phone channels with no phone", async () => {
    const onPairPhone = await mount();
    const text = document.body.textContent ?? "";
    for (const name of ["iMessage", "Telegram", "WhatsApp", "Discord", "Slack"]) expect(text).toContain(name);
    const pair = [...document.querySelectorAll("button")].find((button) => button.textContent === "Pair a phone");
    expect(pair).toBeTruthy();
    await act(async () => { pair!.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(onPairPhone).toHaveBeenCalled();
  });

  it("shows the carrying phone for iMessage once an iPhone is paired", async () => {
    f.phones = [iphone()];
    await mount();
    expect(document.body.textContent).toContain("Ready on Ada's iPhone");
  });

  it("starts the connector authorize flow for Telegram and opens the returned link", async () => {
    await mount();
    const connect = [...document.querySelectorAll("button")].find((button) => button.textContent === "Connect");
    expect(connect).toBeTruthy();
    await act(async () => { connect!.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(f.api).toHaveBeenCalledWith("/api/connectors/telegram/authorize", { method: "POST" });
    expect(f.open).toHaveBeenCalledWith("https://composio.dev/link/telegram");
    expect(document.body.textContent).toContain("Waiting for sign-in");
  });

  it("sends an iMessage through the paired iPhone and shows the phone's answer", async () => {
    f.phones = [iphone()];
    f.api.mockImplementation((path: string, init?: { body?: string }) => {
      if (path === "/api/connectors/catalog") return Promise.resolve({ configured: true });
      if (path === "/api/phones/session%3Aone/jobs") {
        expect(JSON.parse(init?.body ?? "{}")).toEqual({
          tool: "PHONE_SEND_MESSAGE",
          arguments: { to: "Maria", text: "On my way" },
        });
        return Promise.resolve({ ok: true, result: { sent: true } });
      }
      return Promise.resolve({});
    });
    await mount();
    const row = [...document.querySelectorAll("li")].find((li) => li.textContent?.includes("iMessage"))!;
    const open = [...row.querySelectorAll("button")].find((button) => button.textContent === "Send")!;
    await act(async () => { open.dispatchEvent(new MouseEvent("click", { bubbles: true })); });

    const input = row.querySelector("input")!;
    const area = row.querySelector("textarea")!;
    const setValue = (element: HTMLInputElement | HTMLTextAreaElement, value: string) => {
      const proto = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(element, value);
      element.dispatchEvent(new Event("input", { bubbles: true }));
    };
    await act(async () => {
      setValue(input, "Maria");
      setValue(area, "On my way");
    });
    const form = row.querySelector("form")!;
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(document.body.textContent).toContain("Finished on Ada's iPhone");
  });
});
