// @vitest-environment happy-dom
// The Threads surface draws every channel's tasks in one list. These mount the real page against the real store context
// and prove the three things that matter: it lists what the store holds, the tabs and the search narrow it, and a row
// opens its channel and thread through the store's own actions.
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { initialState, StoreContext, type AppState } from "@/state/store";
import { ThreadsPage } from "./ThreadsPage";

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
    children: createElement(ThreadsPage),
  }));
});

const rows = () => Array.from(document.querySelectorAll<HTMLElement>("[data-thread-row]"));

beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  dispatch.mockClear();
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

describe("ThreadsPage", () => {
  it("lists every channel's threads, grouped by channel", async () => {
    await mount({
      bots: [bot("ember")],
      groups: [
        group("design", "Design", [
          { threadId: "t1", title: "Palette", createdAt: 1, updatedAt: 2, lastThreadOrderAt: 2 },
          { threadId: "t2", title: "Icons", createdAt: 1, updatedAt: 3, lastThreadOrderAt: 3 },
        ]),
        group("ops", "Ops", [{ threadId: "t3", title: "Deploy", createdAt: 1, updatedAt: 4, lastThreadOrderAt: 4 }]),
      ],
    });
    expect(rows()).toHaveLength(3);
    expect(document.querySelector('[data-thread-group="design"]')).not.toBeNull();
    expect(document.querySelector('[data-thread-group="ops"]')).not.toBeNull();
    // Newest activity leads.
    expect(rows()[0]?.getAttribute("data-thread-row")).toBe("t3");
  });

  it("leaves DMs out, since a DM is one conversation rather than a list", async () => {
    await mount({
      bots: [bot("ember")],
      groups: [
        group("design", "Design", [{ threadId: "t1", title: "Palette", createdAt: 1, updatedAt: 2 }]),
        { ...group("dm-ember", "Ember", [{ threadId: "d1", title: "Hi", createdAt: 1, updatedAt: 2 }]), dm: true } as never,
      ],
    });
    expect(rows().map((row) => row.getAttribute("data-thread-row"))).toEqual(["t1"]);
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
    expect(rows()[0]?.getAttribute("data-thread-row")).toBe("live");

    await act(async () => {
      document.querySelector<HTMLButtonElement>('[data-thread-tab="archived"]')?.click();
    });
    expect(rows().map((row) => row.getAttribute("data-thread-row"))).toEqual(["old"]);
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
      setter.call(input, "deploy");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(rows().map((row) => row.getAttribute("data-thread-row"))).toEqual(["t3"]);
  });

  it("opens a row by selecting its channel and switching to its thread", async () => {
    await mount({
      bots: [bot("ember")],
      groups: [group("design", "Design", [{ threadId: "t1", title: "Palette", createdAt: 1, updatedAt: 2 }])],
    });
    await act(async () => {
      document.querySelector<HTMLButtonElement>('[data-thread-row="t1"] button')?.click();
    });
    expect(dispatch).toHaveBeenCalledWith({ type: "select", id: "design" });
    expect(dispatch).toHaveBeenCalledWith({ type: "switchGroupTask", groupId: "design", threadId: "t1" });
  });
});