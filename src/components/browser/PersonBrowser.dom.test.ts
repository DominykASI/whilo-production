// @vitest-environment happy-dom
// The person picks whose browser to drive; the panel below always runs in person mode.
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Bot } from "@/state/store";

const bots: Bot[] = [
  { id: "scout", threadId: "t-scout", name: "Scout", title: "", description: "", soul: "", notifications: true, color: "green", unread: false, messages: [], modelSelection: { instanceId: "claude", model: "m" } },
  { id: "piper", threadId: "t-piper", name: "Piper", title: "", description: "", soul: "", notifications: true, color: "blue", unread: false, messages: [], modelSelection: { instanceId: "claude", model: "m" }, browser: false },
  { id: "bea", threadId: "t-bea", name: "Bea", title: "", description: "", soul: "", notifications: true, color: "red", unread: false, messages: [], modelSelection: { instanceId: "claude", model: "m" } },
];

vi.mock("@/state/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/state/store")>();
  return { ...original, useStore: () => ({ state: { ...original.initialState, bots }, dispatch: vi.fn() }) };
});
vi.mock("../BrowserPanel", () => ({
  BrowserPanel: (props: { bot: Bot; person?: boolean }) => createElement("div", {
    "data-browser-panel": "",
    "data-bot": props.bot.id,
    "data-person": String(props.person === true),
  }),
}));

const { PersonBrowser } = await import("./PersonBrowser");

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  flushSync(() => root.unmount());
  host.remove();
});

const panel = () => host.querySelector<HTMLElement>("[data-browser-panel]");

describe("PersonBrowser", () => {
  it("opens the given bot's browser in person mode and lists only bots whose browser is on", () => {
    flushSync(() => root.render(createElement(PersonBrowser, { bot: bots[0]! })));
    expect(panel()?.dataset.bot).toBe("scout");
    expect(panel()?.dataset.person).toBe("true");
    const options = [...host.querySelectorAll("option")].map((option) => option.textContent);
    expect(options).toEqual(["Scout", "Bea"]);
  });

  it("switches to another bot's browser when the person picks one", () => {
    flushSync(() => root.render(createElement(PersonBrowser, { bot: bots[0]! })));
    const select = host.querySelector("select")!;
    flushSync(() => {
      select.value = "bea";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(panel()?.dataset.bot).toBe("bea");
    expect(panel()?.dataset.person).toBe("true");
  });
});
