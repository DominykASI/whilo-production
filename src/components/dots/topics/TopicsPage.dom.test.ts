// @vitest-environment happy-dom
// The Topics surface draws the same threads the Threads page reads, grouped by channel with a status glyph per row.
// These mount the real page against the real store context and prove the list, the status marks, the tabs and the
// search, and that a row opens its channel and thread through the store's own actions.
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { initialState, StoreContext, type AppState } from "@/state/store";
import { TopicsPage } from "./TopicsPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
const dispatch = vi.fn();

const bot = (id: string) => ({ id, name: id, messages: [] }) as unknown as AppState["bots"][number];

const group = (id: string, name: string, tasks: Array<Record<string, unknown>>) => ({
  id,
  name,
  memberIds: ["ember"],
  messages: [],
  hasMore: false,
  tasks,
}) as unknown as AppState["groups"][number];

const mount = (state: Partial<AppState>) => act(async () => {
  root.render(createElement(StoreContext.Provider, {
    value: {
      state: { ...initialState, ...state } as AppState,
      dispatch,
      flushBotPatches: vi.fn(),
      refreshInstances: vi.fn(),
      refreshModels: vi.fn(),
    } as never,
    children: createElement(TopicsPage),
  }));
});

const rows = () => Array.from(document.querySelectorAll<HTMLElement>("[data-topic-row]"));

beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  dispatch.mockClear();
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

describe("TopicsPage", () => {
  it("lists every channel's topics, grouped under a topic header per channel", async () => {
    await mount({
      bots: [bot("ember")],
      groups: [
        group("design", "Design", [
          { threadId: "t1", title: "Palette", createdAt: 1, updatedAt: 2 },
          { threadId: "t2", title: "Icons", createdAt: 1, updatedAt: 3 },
        ]),
        group("ops", "Ops", [{ threadId: "t3", title: "Deploy", createdAt: 1, updatedAt: 4 }]),
      ],
    });
    expect(rows()).toHaveLength(3);
    expect(document.querySelector('[data-topic-group="design"]')).not.toBeNull();
    expect(document.querySelector('[data-topic-group="ops"]')).not.toBeNull();
    expect(rows()[0]?.getAttribute("data-topic-row")).toBe("t3");
  });

  it("marks each row's status: working, waiting on you, archived, pinned", async () => {
    await mount({
      bots: [bot("ember")],
      groups: [
        group("design", "Design", [
          { threadId: "live", title: "Palette", createdAt: 1, updatedAt: 5, working: true },
          { threadId: "ask", title: "Icons", createdAt: 1, updatedAt: 4, activity: "waiting-on-you" },
          { threadId: "pin", title: "Grid", createdAt: 1, updatedAt: 3, pinned: true },
          { threadId: "old", title: "Old", createdAt: 1, updatedAt: 2, archivedAt: 6 },
        ]),
      ],
    });
    // Archived topics leave the default tab, so the status check reads the "all" tab.
    await act(async () => {
      document.querySelector<HTMLButtonElement>('[data-topic-tab="all"]')?.click();
    });
    const status = (id: string) => rows().find((row) => row.getAttribute("data-topic-row") === id)
      ?.getAttribute("data-topic-status");
    expect(status("live")).toBe("working");
    expect(status("ask")).toBe("waiting");
    expect(status("pin")).toBe("idle");
    expect(status("old")).toBe("archived");
  });

  it("splits active from archived on the tab that names it", async () => {
    await mount({
      bots: [bot("ember")],
      groups: [
        group("design", "Design", [
          { threadId: "live", title: "Palette", createdAt: 1, updatedAt: 2 },
          { threadId: "old", title: "Icons", createdAt: 1, updatedAt: 3, archivedAt: 5 },
        ]),
      ],
    });
    expect(rows()).toHaveLength(1);

    await act(async () => {
      document.querySelector<HTMLButtonElement>('[data-topic-tab="archived"]')?.click();
    });
    expect(rows().map((row) => row.getAttribute("data-topic-row"))).toEqual(["old"]);
  });

  it("narrows by the search box, on the title and the channel name", async () => {
    await mount({
      bots: [bot("ember")],
      groups: [
        group("design", "Design", [{ threadId: "t1", title: "Palette", createdAt: 1, updatedAt: 2 }]),
        group("ops", "Ops", [{ threadId: "t3", title: "Deploy", createdAt: 1, updatedAt: 4 }]),
      ],
    });
    const input = document.querySelector<HTMLInputElement>('input[aria-label]')!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, "ops");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(rows().map((row) => row.getAttribute("data-topic-row"))).toEqual(["t3"]);
  });

  it("opens a row by selecting its channel and switching to its topic", async () => {
    await mount({
      bots: [bot("ember")],
      groups: [group("design", "Design", [{ threadId: "t1", title: "Palette", createdAt: 1, updatedAt: 2 }])],
    });
    await act(async () => {
      document.querySelector<HTMLButtonElement>('[data-topic-row="t1"] button')?.click();
    });
    expect(dispatch).toHaveBeenCalledWith({ type: "select", id: "design" });
    expect(dispatch).toHaveBeenCalledWith({ type: "switchGroupTask", groupId: "design", threadId: "t1" });
  });

  it("shows the empty state with a start action when there are no topics at all", async () => {
    await mount({ bots: [bot("ember")], groups: [] });
    expect(rows()).toHaveLength(0);
    const cta = Array.from(document.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("topic") || button.textContent?.includes("Tópico"));
    expect(cta).toBeTruthy();
  });
});
