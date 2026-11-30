// @vitest-environment happy-dom
// The dots shell is the frame every dots surface hangs on: the agent rail, the
// section list and the canvas. A dead nav row, a missing status dot or a
// canvas that mounts the wrong page fails here.
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { initialState, StoreContext, type AppState, type Bot } from "@/state/store";
import { DotsShell } from "./DotsShell";
import { DOTS_SECTIONS } from "./dots-config";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
const dispatch = vi.fn();

const bot = (id: string, extra: Partial<Bot> = {}) =>
  ({
    id,
    threadId: `thread-${id}`,
    name: `Bot ${id}`,
    title: "",
    description: "",
    notifications: true,
    color: "blue",
    unread: false,
    modelSelection: {},
    ...extra,
  }) as unknown as Bot;

const mount = (children: ReactElement, state: Partial<AppState> = {}) =>
  act(async () => {
    root.render(
      createElement(StoreContext.Provider, {
        value: {
          state: { ...initialState, ...state } as AppState,
          dispatch,
          flushBotPatches: vi.fn(),
          refreshInstances: vi.fn(),
          refreshModels: vi.fn(),
        } as never,
        children,
      }),
    );
  });

const sectionButton = (label: string) =>
  [...document.querySelectorAll<HTMLElement>(".dots-section")].find((el) => el.textContent?.includes(label));

beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  dispatch.mockClear();
  localStorage.clear();
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("the dots shell", () => {
  it("lists every openbot.run section in the nav, with the open one marked", async () => {
    await mount(createElement(DotsShell, { initialSection: "topics" }));
    const buttons = [...document.querySelectorAll<HTMLElement>(".dots-section")];
    expect(buttons.length).toBe(DOTS_SECTIONS.length);
    const topics = sectionButton("Topics");
    expect(topics?.getAttribute("aria-current")).toBe("page");
    expect(buttons.filter((el) => el.getAttribute("aria-current") === "page").length).toBe(1);
  });

  it("moves the canvas to a section on click and preloads its slot", async () => {
    await mount(createElement(DotsShell, { initialSection: "topics" }));
    const usage = sectionButton("Usage");
    await act(async () => usage!.click());
    expect(sectionButton("Usage")?.getAttribute("aria-current")).toBe("page");
    expect(sectionButton("Topics")?.getAttribute("aria-current")).toBeNull();
  });

  it("walks the section list with the arrow keys", async () => {
    await mount(createElement(DotsShell, { initialSection: "agents" }));
    const agents = sectionButton("Agents")!;
    agents.focus();
    await act(async () => {
      agents.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    });
    expect(sectionButton("Workflows")?.getAttribute("aria-current")).toBe("page");
    await act(async () => {
      document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
    });
    expect(sectionButton("Plans & credits")?.getAttribute("aria-current")).toBe("page");
  });

  it("shows each agent on the rail with a status dot and opens its chat on click", async () => {
    await mount(createElement(DotsShell, { initialSection: "topics" }), {
      bots: [bot("a", { unread: true }), bot("b")],
      selectedId: "b",
    });
    const railButtons = [...document.querySelectorAll<HTMLElement>(".dots-rail-agent")];
    expect(railButtons.length).toBe(2);
    expect(railButtons[0]!.querySelector(".dots-rail-dot")?.getAttribute("data-status")).toBe("unread");
    expect(railButtons[1]!.querySelector(".dots-rail-dot")?.getAttribute("data-status")).toBe("idle");
    await act(async () => railButtons[0]!.click());
    expect(dispatch).toHaveBeenCalledWith({ type: "select", id: "a" });
    expect(sectionButton("Agents")?.getAttribute("aria-current")).toBe("page");
  });

  it("mounts the landed topics page in the canvas", async () => {
    // Warm the lazy chunk first: vite transforms the page's dep graph on first
    // import, which can outlast the poll below on a loaded machine.
    await import("./topics/TopicsPage");
    await mount(createElement(DotsShell, { initialSection: "topics" }));
    // The slot's loader resolves from the warmed cache; poll until it renders.
    for (let i = 0; i < 400 && !document.querySelector(".dots-topics"); i += 1) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
    }
    const page = document.querySelector(".dots-topics");
    expect(page).not.toBeNull();
    expect(document.querySelector("[data-dots-placeholder='topics']")).toBeNull();
  });

  it("shows the offline banner with both ways forward when hydrated but not connected", async () => {
    await mount(createElement(DotsShell, { initialSection: "topics" }), { hydrated: true, connected: false });
    const banner = document.querySelector(".dots-offline");
    expect(banner).not.toBeNull();
    expect(banner!.textContent).toContain("Not connected");
  });

  it("stays quiet about connection before hydration", async () => {
    await mount(createElement(DotsShell, { initialSection: "topics" }), { connected: false });
    expect(document.querySelector(".dots-offline")).toBeNull();
  });
});
