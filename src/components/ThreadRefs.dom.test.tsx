// @vitest-environment happy-dom
// `#channel` references inside a message body: a channel the reader can see becomes a link that opens it, and a
// name that matches nothing stays plain words. Renders the real ThreadRefText over a mocked store.
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Group } from "@/state/store";

const fixture = vi.hoisted(() => ({ dispatch: vi.fn(), state: { groups: [] as unknown[] } }));
vi.mock("@/state/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/state/store")>();
  return { ...original, useStore: () => ({ state: { ...original.initialState, groups: fixture.state.groups }, dispatch: fixture.dispatch }) };
});

const { ThreadRefText } = await import("./ThreadRefs");

const group = (id: string, name: string): Group => ({
  id, name, dm: false, memberIds: [], threadId: `t${id}`, tasks: [], messages: [], unread: false,
  defaultResponder: { kind: "everyone" }, bulletin: "", createdAt: 0,
});

let host: HTMLDivElement;
let root: Root;
const render = (text: string) => flushSync(() => root.render(createElement(ThreadRefText, { text })));

beforeEach(() => {
  fixture.dispatch.mockClear();
  fixture.state.groups = [];
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  flushSync(() => root.unmount());
  host.remove();
});

describe("ChannelRefText", () => {
  it("turns a #channel the reader can see into a link that opens it", () => {
    fixture.state.groups = [group("g1", "Design")];
    render("ask in #design please");
    const link = document.querySelector<HTMLButtonElement>("[data-channel-ref]");
    expect(link?.textContent).toBe("#design");
    flushSync(() => link?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(fixture.dispatch).toHaveBeenCalledWith({ type: "select", id: "g1" });
  });

  it("leaves a #name that matches no visible channel as plain words", () => {
    render("ask in #nowhere");
    expect(document.querySelector("[data-channel-ref]")).toBeNull();
    expect(document.body.textContent).toContain("#nowhere");
  });

  it("matches a channel name ignoring case", () => {
    fixture.state.groups = [group("g1", "Design")];
    render("see #DESIGN");
    expect(document.querySelector("[data-channel-ref]")?.textContent).toBe("#DESIGN");
  });
});
