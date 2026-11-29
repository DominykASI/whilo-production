// @vitest-environment happy-dom
// Person mode: the view takes the browser for the person on connect, site shortcuts navigate it,
// and the profile note says where logins live.
import { createElement, useEffect } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Bot } from "@/state/store";

const fake = vi.hoisted(() => {
  const state = { sent: [] as unknown[], takes: 0, releases: 0 };
  const transport = {
    send(input: unknown) { state.sent.push(input); },
    drain: async () => {},
    settle: async () => {},
    size: () => 0,
    stopped: () => false,
    take: async () => { state.takes += 1; return { waited: false }; },
    release: async () => { state.releases += 1; },
  };
  const client = { send: () => true, stop: () => {}, transport };
  return { state, client };
});

vi.mock("@/state/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/state/store")>();
  return { ...original, useStore: () => ({ state: original.initialState, dispatch: vi.fn() }) };
});
vi.mock("@/lib/page-visible", () => ({ usePageVisible: () => true }));
vi.mock("@/lib/browser-pip", () => ({
  supportsBrowserPictureInPicture: () => false,
  useBrowserPictureInPicture: () => "",
}));
vi.mock("./StreamSurface", () => ({
  StreamSurface: (props: {
    label?: string;
    onClient?: (client: unknown) => void;
    onConnectedChange?: (connected: boolean) => void;
    onControl?: (control: unknown) => void;
  }) => {
    useEffect(() => {
      props.onClient?.(fake.client);
      props.onConnectedChange?.(true);
      props.onControl?.({ canOperate: true, controller: "agent", generation: 1, dialog: null });
    }, []);
    return createElement("div", { "data-stub-surface": props.label });
  },
}));
vi.mock("../BrowserProfilesManager", () => ({ BrowserProfilesManager: () => null }));
vi.mock("./MoreMenu", () => ({ MoreMenu: () => null }));
vi.mock("./PasskeyNotice", () => ({ PasskeyNotice: () => null }));

const { LiveBrowser } = await import("../BrowserPanel");

const bot: Bot = {
  id: "scout", threadId: "thread-scout", name: "Scout", title: "Researcher", description: "", soul: "",
  notifications: true, color: "green", unread: false, messages: [],
  modelSelection: { instanceId: "claude", model: "claude-opus-5-5" },
};

let host: HTMLDivElement;
let root: Root;
const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
};
const click = (element: Element) => {
  flushSync(() => element.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })));
};

beforeEach(() => {
  fake.state.sent = [];
  fake.state.takes = 0;
  fake.state.releases = 0;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  flushSync(() => root.unmount());
  host.remove();
});

describe("LiveBrowser in person mode", () => {
  it("takes the browser for the person, shows the shortcuts and the logins note, and navigates on a shortcut", async () => {
    flushSync(() => root.render(createElement(LiveBrowser, { bot, person: true })));
    await settle();

    expect(fake.state.takes).toBe(1);
    expect(host.textContent).toContain("Logins stay in this browser profile on the server");
    const instagram = [...host.querySelectorAll("button")].find((button) => button.textContent === "Instagram");
    expect(instagram).toBeTruthy();

    click(instagram!);
    await settle();
    expect(fake.state.sent).toContainEqual({ type: "navigate", url: "https://www.instagram.com/" });
  });

  it("does not take the browser on its own for the bot's view", async () => {
    flushSync(() => root.render(createElement(LiveBrowser, { bot })));
    await settle();
    expect(fake.state.takes).toBe(0);
    expect(host.querySelector("[data-person-bar]")).toBeNull();
  });
});
