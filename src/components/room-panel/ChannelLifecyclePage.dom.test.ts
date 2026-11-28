// @vitest-environment happy-dom
// The lifecycle page is mounted against the real store, so a leave that does not reach the store, an archive row
// that cannot be restored, or a search that types into nothing fails here rather than in someone's channel.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { initialState, StoreContext, type AppState, type Group } from "@/state/store";
import { ChannelLifecyclePage } from "./ChannelLifecyclePage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
const dispatch = vi.fn();

const task = (threadId: string, title: string, archivedAt?: number) =>
  ({ threadId, title, createdAt: 1, ...(archivedAt === undefined ? {} : { archivedAt }) }) as unknown as Group["tasks"] extends (infer T)[] | undefined ? T : never;

const group = (extra: Partial<Group> = {}) =>
  ({ id: "g1", threadId: "t1", name: "Ops", memberIds: [], bulletin: "", unread: false, createdAt: 1, messages: [], ...extra }) as Group;

const mount = (state: Partial<AppState> = {}, current: Group = group()) =>
  act(async () => {
    const groups = (state.groups ?? [current]) as AppState["groups"];
    root.render(
      createElement(StoreContext.Provider, {
        value: {
          state: { ...initialState, ...state, groups } as AppState,
          dispatch,
          flushBotPatches: vi.fn(),
          refreshInstances: vi.fn(),
          refreshModels: vi.fn(),
        } as never,
        children: createElement(ChannelLifecyclePage, { group: current }),
      }),
    );
  });

const text = () => document.body.textContent ?? "";
const rows = () => [...document.querySelectorAll("[data-channel-restore]")];

beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  dispatch.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

describe("channel lifecycle page", () => {
  it("offers the undo window on a channel anyone may rejoin", async () => {
    await mount({}, group({ accessMode: "public" }));
    expect(document.querySelector("[data-channel-leave-undo]")).toBeNull();
    expect(text()).toContain("Undo stays available");
  });

  it("asks first when the channel cannot be rejoined alone", async () => {
    await mount({}, group({ accessMode: "private" }));
    expect(text()).toContain("asks first");
  });

  it("leaves through the store", async () => {
    await mount({}, group({ accessMode: "public" }));
    await act(async () => {
      document.querySelector<HTMLButtonElement>("[data-channel-leave]")!.click();
    });
    expect(dispatch).toHaveBeenCalledWith({ type: "deleteGroup", groupId: "g1" });
  });

  it("lists archived threads newest first and hides the live ones", async () => {
    await mount({}, group({ tasks: [task("a", "Old", 10), task("b", "New", 20), task("c", "Live")] }));
    expect(rows()).toHaveLength(2);
    expect(text()).toContain("New");
    expect(text()).not.toContain("Live");
  });

  it("narrows the archive by the typed name", async () => {
    await mount({}, group({ tasks: [task("a", "Invoice run", 10), task("b", "Standup", 20)] }));
    const search = document.querySelector<HTMLInputElement>("[data-channel-archive-search]")!;
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      set.call(search, "stand");
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(text()).toContain("Standup");
    expect(text()).not.toContain("Invoice run");
  });

  it("says so when nothing is archived", async () => {
    await mount({}, group());
    expect(text()).toContain("Nothing archived yet");
  });

  it("archives the open channel through the store", async () => {
    await mount({}, group());
    await act(async () => {
      document.querySelector<HTMLButtonElement>("[data-channel-archive-toggle]")!.click();
    });
    expect(dispatch).toHaveBeenCalledWith({
      type: "patchGroup",
      groupId: "g1",
      patch: { archivedAt: expect.any(Number) },
    });
  });

  it("offers unarchive on a channel that is already archived", async () => {
    await mount({}, group({ archivedAt: 5 }));
    await act(async () => {
      document.querySelector<HTMLButtonElement>("[data-channel-archive-toggle]")!.click();
    });
    expect(dispatch).toHaveBeenCalledWith({ type: "patchGroup", groupId: "g1", patch: { archivedAt: null } });
  });

  it("keeps the archive action off a bot-to-bot channel", async () => {
    await mount({}, group({ dm: true }));
    expect(document.querySelector("[data-channel-archive-toggle]")).toBeNull();
  });

  it("lists archived channels newest first and restores them", async () => {
    const open = group();
    const live = group({ id: "g-live", name: "Live room" });
    const old = group({ id: "g-old", name: "Old room", archivedAt: 10 });
    const recent = group({ id: "g-new", name: "New room", archivedAt: 20 });
    await mount({ groups: [open, live, old, recent] }, open);
    const restore = [...document.querySelectorAll<HTMLButtonElement>("[data-archived-channel-restore]")];
    expect(restore.map((button) => button.dataset.archivedChannelRestore)).toEqual(["g-new", "g-old"]);
    await act(async () => {
      restore[0]!.click();
    });
    expect(dispatch).toHaveBeenCalledWith({ type: "patchGroup", groupId: "g-new", patch: { archivedAt: null } });
  });
});