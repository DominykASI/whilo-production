// @vitest-environment happy-dom
// The bar and the panel are mounted against the real store, so a dead click, a missing pin, or a toggle that does not
// reach the store fails here rather than in someone's channel.
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./Avatar", () => ({ BotAvatar: () => createElement("span", { "data-avatar": "" }) }));

import { initialState, StoreContext, type AppState, type Group } from "@/state/store";
import { ChannelPinnedBar } from "./ChannelPins";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
const dispatch = vi.fn();

const message = (id: string, extra: Record<string, unknown> = {}) => ({
  id, role: "bot", kind: "text", text: `text ${id}`, at: 1, from: { name: `Pet ${id}` }, ...extra,
}) as unknown as AppState["groups"][number]["messages"][number];

const group = (extra: Partial<Group> = {}) => ({
  id: "g1", threadId: "t1", name: "design", memberIds: [], bulletin: "", unread: false,
  createdAt: 1, messages: [], ...extra,
}) as Group;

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

const bar = () => document.querySelector("[data-channel-pinned-bar]");
const panel = () => document.querySelector("[data-channel-pins-panel]");

beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  dispatch.mockClear();
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

describe("ChannelPinnedBar", () => {
  it("shows nothing when the channel has no pins", async () => {
    await mount(createElement(ChannelPinnedBar, { group: group({ messages: [message("a")] }) }));
    expect(bar()).toBeNull();
  });

  it("shows the latest pin with its author and text", async () => {
    await mount(createElement(ChannelPinnedBar, {
      group: group({ messages: [message("a"), message("b")], pinnedMessageIds: ["b", "a"], pinnedMessageId: "b" }),
    }));
    expect(bar()!.textContent).toContain("Pet b");
    expect(bar()!.textContent).toContain("text b");
  });

  it("falls back to a legacy single pin", async () => {
    await mount(createElement(ChannelPinnedBar, {
      group: group({ messages: [message("a")], pinnedMessageId: "a" }),
    }));
    expect(bar()!.textContent).toContain("text a");
  });

  it("opens the panel listing every pin, newest first", async () => {
    await mount(createElement(ChannelPinnedBar, {
      group: group({ messages: [message("a"), message("b")], pinnedMessageIds: ["b", "a"] }),
    }));
    await act(async () => { bar()!.querySelector<HTMLElement>("[data-channel-pins-toggle]")!.click(); });
    const jumps = panel()!.querySelectorAll("[data-pin-jump]");
    expect(jumps[0].textContent).toContain("Pet b");
    expect(jumps[1].textContent).toContain("Pet a");
  });

  it("unpinning from the bar writes the shorter list and moves the latest pin", async () => {
    await mount(createElement(ChannelPinnedBar, {
      group: group({ messages: [message("a"), message("b")], pinnedMessageIds: ["b", "a"] }),
    }));
    const unpin = bar()!.querySelectorAll("button");
    await act(async () => { unpin[unpin.length - 1].click(); });
    expect(dispatch).toHaveBeenCalledWith({
      type: "patchGroup",
      groupId: "g1",
      patch: { pinnedMessageIds: ["a"], pinnedMessageId: "a" },
    });
  });

  it("jumping from the panel focuses that message", async () => {
    await mount(createElement(ChannelPinnedBar, {
      group: group({ messages: [message("a"), message("b")], pinnedMessageIds: ["b", "a"] }),
    }));
    await act(async () => { bar()!.querySelector<HTMLElement>("[data-channel-pins-toggle]")!.click(); });
    await act(async () => { panel()!.querySelector<HTMLElement>('[data-pin-jump="a"]')!.click(); });
    expect(dispatch).toHaveBeenCalledWith({ type: "focusMessage", threadId: "t1", messageId: "a" });
  });
});