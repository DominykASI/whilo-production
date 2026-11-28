// @vitest-environment happy-dom
// The dropdown is the product's front door: two doors to real work (Channels, Messages), the Inbox, and the two modes.
// These mount the real component against the real store so a dead click, a duplicate mode row or a missing menu item
// fails here rather than in someone's hands.
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const inbox = vi.hoisted(() => ({ open: vi.fn() }));
vi.mock("@/state/inbox", () => ({ openInbox: inbox.open }));

import { initialState, StoreContext, type AppState, type Group } from "@/state/store";
import { WhiloModeToggle } from "./WhiloModeToggle";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
const dispatch = vi.fn();

const group = (id: string, extra: Partial<Group> = {}) => ({ id, name: id, messages: [], hasMore: false, ...extra }) as Group;

const mount = (children: ReactElement, state: Partial<AppState> = {}) => act(async () => {
  root.render(createElement(StoreContext.Provider, {
    value: {
      state: { ...initialState, ...state } as AppState,
      dispatch,
      flushBotPatches: vi.fn(),
      refreshInstances: vi.fn(),
      refreshModels: vi.fn(),
    } as never,
    children,
  }));
});

const trigger = () => document.querySelector<HTMLElement>("[data-whilo-mode-trigger]")!;
const openMenu = () => act(async () => { trigger().click(); });
const menuItem = (name: string) => document.querySelector<HTMLElement>(`[data-module="${name}"]`);
const modeItem = (name: string) => document.querySelector<HTMLElement>(`[data-mode="${name}"]`);
const click = (element: HTMLElement | null) => act(async () => { element!.click(); });

beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  dispatch.mockClear();
  inbox.open.mockClear();
  localStorage.clear();
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("the Whilo dropdown", () => {
  it("offers Channels and Messages next to the two modes, and nothing twice", async () => {
    await mount(createElement(WhiloModeToggle));
    await openMenu();
    expect(menuItem("channels")).not.toBeNull();
    expect(menuItem("messages")).not.toBeNull();
    expect(modeItem("pets")).not.toBeNull();
    expect(modeItem("dots")).not.toBeNull();
    expect(document.querySelectorAll("[data-mode]").length).toBe(2);
  });

  it("opens the first channel when Channels is chosen, so the door is never a dead click", async () => {
    await mount(createElement(WhiloModeToggle), { groups: [group("design"), group("eng")] });
    await openMenu();
    await click(menuItem("channels"));
    expect(dispatch).toHaveBeenCalledWith({ type: "select", id: "design" });
  });

  it("falls back to the chat when there is no channel yet", async () => {
    await mount(createElement(WhiloModeToggle), { groups: [] });
    await openMenu();
    await click(menuItem("channels"));
    expect(dispatch).toHaveBeenCalledWith({ type: "showChat" });
  });

  it("opens Messages as its own surface", async () => {
    await mount(createElement(WhiloModeToggle));
    await openMenu();
    await click(menuItem("messages"));
    expect(dispatch).toHaveBeenCalledWith({ type: "showSurface", surface: "messages" });
  });

  it("opens the Inbox panel", async () => {
    await mount(createElement(WhiloModeToggle));
    await openMenu();
    await click(menuItem("inbox"));
    expect(inbox.open).toHaveBeenCalled();
  });

  it("shows how many channels there are, so a person sees there is work in there", async () => {
    await mount(createElement(WhiloModeToggle), { groups: [group("a"), group("b"), group("dm", { dm: true })] });
    await openMenu();
    expect(menuItem("channels")!.textContent).toContain("2");
  });
});