// @vitest-environment happy-dom
// The channel settings page in a real DOM: the access mode writes the room, a permission answer flips what the
// resolver decides, only custom roles are offered as role targets, and people can be added as exception targets
// the same way the server's send guard resolves them.
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Group } from "@/state/store";
import type { Role } from "@/lib/roles";
import type { ChannelMember } from "@/lib/member-groups";
import { CHANNEL_KEYS } from "../../../shared/channel-override";

const fixture = vi.hoisted(() => ({
  dispatch: vi.fn(),
  column: null as { roles: Role[]; people: Extract<ChannelMember, { kind: "person" }>[] } | null,
}));
vi.mock("@/state/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/state/store")>();
  return { ...original, useStore: () => ({ state: original.initialState, dispatch: fixture.dispatch }) };
});
vi.mock("@/state/team-roles", () => ({ useMembersColumn: () => fixture.column }));

const { ChannelAccessPage } = await import("./ChannelAccessPage");

const role = (over: Partial<Role>): Role => ({
  id: "r", kind: "custom", name: "Role", icon: "shield", color: "#888", position: 10,
  permissions: [], mentionable: false, hoist: false, people: 0, editable: true, givable: true, ...over,
});
const EVERYONE = role({ id: "everyone", name: "Everyone", kind: "everyone", position: 0, permissions: ["post", "talk_to_agents", "manage_channels"] });
const CREW = role({ id: "crew", name: "Crew", permissions: ["post"] });

const person = (over: Partial<Extract<ChannelMember, { kind: "person" }>>): Extract<ChannelMember, { kind: "person" }> => ({
  kind: "person", userId: "ana@x.com", name: "Ana", role: "member", roleIds: ["crew"], presence: "online", ...over,
});

const room = (patch: Partial<Group> = {}): Group => ({
  id: "g1", threadId: "t1", name: "general", memberIds: [], defaultResponder: { kind: "everyone" },
  bulletin: "", unread: false, createdAt: 0, messages: [], accessMode: "public", channelOverrides: [], ...patch,
});

let host: HTMLDivElement;
let root: Root;
const render = (group: Group, roles: Role[] = [EVERYONE, CREW]) =>
  flushSync(() => root.render(createElement(ChannelAccessPage, { group, roles })));
const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T & HTMLElement>(selector);
const click = (element: Element | null) => {
  if (!element) throw new Error("nothing to click");
  flushSync(() => element.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })));
};
const choose = (select: HTMLSelectElement | null, value: string) => {
  if (!select) throw new Error("nothing to choose");
  flushSync(() => {
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
};

beforeEach(() => {
  fixture.dispatch.mockClear();
  fixture.column = null;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  flushSync(() => root.unmount());
  host.remove();
});

describe("ChannelAccessPage", () => {
  it("writes the access mode when another is picked", () => {
    render(room());
    click($('[channel-access-mode="private"]'));
    expect(fixture.dispatch).toHaveBeenCalledWith({ type: "patchGroup", groupId: "g1", patch: { accessMode: "private" } });
  });

  it("denies a key for everyone when that answer is chosen", () => {
    render(room());
    click($('[data-override-target="everyone"] [override-everyone-post="deny"]'));
    expect(fixture.dispatch).toHaveBeenCalledWith({
      type: "patchGroup",
      groupId: "g1",
      patch: { channelOverrides: [{ target: "everyone", allow: [], deny: ["post"] }] },
    });
  });

  it("offers every custom role as a target, and everyone", () => {
    render(room());
    expect($('[data-override-target="crew"]')).toBeTruthy();
    expect($('[data-override-target="everyone"]')).toBeTruthy();
  });

  it("resolves every base key as allowed with no exceptions", () => {
    render(room());
    expect(document.querySelectorAll("[data-channel-perm-resolved] .text-emerald-600")).toHaveLength(
      CHANNEL_KEYS.length,
    );
  });

  it("resolves a denied key as denied, live from the room's own exceptions", () => {
    render(room({ channelOverrides: [{ target: "everyone", allow: [], deny: ["post"] }] }));
    expect(document.querySelectorAll("[data-channel-perm-resolved] .text-red-500")).toHaveLength(1);
  });

  it("shows each target's effective answer under its row", () => {
    render(room({ channelOverrides: [{ target: "everyone", allow: [], deny: ["post"] }] }));
    const everyoneRow = $('[data-override-target="everyone"]')!;
    expect(everyoneRow.querySelector('[data-effective-key="post"]')!.className).toContain("text-red-500");
    expect(everyoneRow.querySelector('[data-effective-key="read"]')!.className).toContain("text-emerald-600");
  });

  it("clears a target's exception back to inherit", () => {
    render(room({ channelOverrides: [{ target: "role", id: "crew", allow: ["post"], deny: [] }] }));
    const row = $('[data-override-target="crew"]')!;
    click(row.querySelector("[data-override-clear]"));
    expect(fixture.dispatch).toHaveBeenCalledWith({
      type: "patchGroup",
      groupId: "g1",
      patch: { channelOverrides: [] },
    });
  });

  it("adds a person as an exception target and writes their team key", () => {
    fixture.column = { roles: [], people: [person({}), person({ userId: "bob@x.com", name: "Bob", roleIds: [] })] };
    render(room());
    choose(document.querySelector<HTMLSelectElement>("[data-channel-access-add-person]"), "ana@x.com");
    const row = $('[data-override-target="person-ana-x-com"]');
    expect(row).toBeTruthy();
    click(row!.querySelector('[override-person-ana-x-com-post="deny"]'));
    expect(fixture.dispatch).toHaveBeenCalledWith({
      type: "patchGroup",
      groupId: "g1",
      patch: { channelOverrides: [{ target: "person", id: "ana@x.com", allow: [], deny: ["post"] }] },
    });
  });

  it("lists a person the channel already names even before the team list loads", () => {
    render(room({ channelOverrides: [{ target: "person", id: "ana@x.com", allow: [], deny: ["read"] }] }));
    const row = $('[data-override-target="person-ana-x-com"]');
    expect(row).toBeTruthy();
    expect(row!.textContent).toContain("ana@x.com");
  });

  it("drops an added person who was never answered, without writing anything", () => {
    fixture.column = { roles: [], people: [person({})] };
    render(room());
    choose(document.querySelector<HTMLSelectElement>("[data-channel-access-add-person]"), "ana@x.com");
    const row = $('[data-override-target="person-ana-x-com"]')!;
    click(row.querySelector("[data-override-clear]"));
    expect(fixture.dispatch).not.toHaveBeenCalled();
    expect($('[data-override-target="person-ana-x-com"]')).toBeNull();
  });
});
