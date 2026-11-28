// The composer is the courtesy; the server is the refusal. This pins the courtesy: which of the three things a room
// puts where its composer would be, and that a denied caller gets the reason plus no textbox.

import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { RoomComposer, composerMode } from "./RoomComposer";
import type { Group } from "@/state/store";

const group = (callerKeys?: Group["callerKeys"]): Group =>
  ({
    id: "g1",
    threadId: "t1",
    name: "dev",
    memberIds: ["b1"],
    defaultResponder: "first",
    bulletin: "",
    unread: false,
    createdAt: 1,
    messages: [],
    tasks: [],
    callerKeys,
  }) as unknown as Group;

const bot = (yourAccess?: "view" | "edit") => ({ id: "b1", name: "Ada", yourAccess }) as never;

describe("composerMode", () => {
  it("offers nothing where the channel's permissions deny read", () => {
    expect(composerMode({ group: group({ read: false, post: true, talk_to_agents: true, manage_channels: false }), members: [] }).kind).toBe("noRead");
  });

  it("still decides read before post", () => {
    expect(composerMode({ group: group({ read: false, post: false, talk_to_agents: true, manage_channels: false }), members: [] }).kind).toBe("noRead");
  });

  it("composes in a channel with no exceptions", () => {
    expect(composerMode({ group: group(), members: [] }).kind).toBe("compose");
  });

  it("composes when the caller holds post", () => {
    expect(composerMode({ group: group({ read: true, post: true, talk_to_agents: true, manage_channels: true }), members: [] }).kind).toBe("compose");
  });

  it("blocks when post is denied", () => {
    expect(composerMode({ group: group({ read: true, post: false, talk_to_agents: true, manage_channels: true }), members: [] }).kind).toBe("blocked");
  });

  it("blocks even when every other key is held, because post is the only one that decides writing", () => {
    const mode = composerMode({ group: group({ read: true, post: false, talk_to_agents: true, manage_channels: true, }), members: [bot("edit")] });
    expect(mode.kind).toBe("blocked");
  });

  it("lets a denied channel's refusal outrank a view-only bot: the channel is the harder reason", () => {
    expect(composerMode({ group: group({ read: true, post: false, talk_to_agents: true, manage_channels: true }), members: [bot("view")] }).kind).toBe("blocked");
  });

  it("narrows to the bot when this person may only view it", () => {
    const mode = composerMode({ group: group(), members: [bot("view")] });
    expect(mode).toMatchObject({ kind: "viewOnly" });
  });

  it("composes when only managing is denied", () => {
    expect(composerMode({ group: group({ read: true, post: true, talk_to_agents: false, manage_channels: false }), members: [] }).kind).toBe("compose");
  });

  it("treats a missing member list as nobody view-only", () => {
    expect(composerMode({ group: group(), members: undefined }).kind).toBe("compose");
  });

  it("marks an archived channel archived even when every permission key is held", () => {
    const archived = { ...group({ read: true, post: true, talk_to_agents: true, manage_channels: true }), archivedAt: 1_000 };
    expect(composerMode({ group: archived, members: [] }).kind).toBe("archived");
  });

  it("still reports noRead before archived: there is no transcript to freeze-view either", () => {
    const archived = { ...group({ read: false, post: true, talk_to_agents: true, manage_channels: true }), archivedAt: 1_000 };
    expect(composerMode({ group: archived, members: [] }).kind).toBe("noRead");
  });

  it("lets archived outrank a per-caller post denial and a view-only bot", () => {
    const denied = { ...group({ read: true, post: false, talk_to_agents: true, manage_channels: false }), archivedAt: 1_000 };
    expect(composerMode({ group: denied, members: [bot("view")] }).kind).toBe("archived");
  });

  it("composes once archivedAt clears back to null", () => {
    const restored = { ...group(), archivedAt: null };
    expect(composerMode({ group: restored, members: [] }).kind).toBe("compose");
  });
});

describe("RoomComposer", () => {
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

  const render = (g: Group) =>
    flushSync(() =>
      root.render(
        <RoomComposer
          group={g}
          members={[]}
          locked={false}
          replyTo={null}
          onClearReply={() => {}}
          onConsumeReply={() => {}}
          onRestoreReply={() => {}}
        />,
      ),
    );

  it("replaces the composer with the reason when post is denied", () => {
    render(group({ read: true, post: false, talk_to_agents: true, manage_channels: false }));
    expect(host.querySelector('[data-testid="post-blocked-composer"]')?.textContent).toContain("permissions");
  });

  it("does not render a textbox a denied caller could type into", () => {
    render(group({ read: true, post: false, talk_to_agents: true, manage_channels: false }));
    expect(host.querySelector("textarea, input[type=text]")).toBeNull();
  });

  it("replaces the composer with the archived notice in an archived channel", () => {
    render({ ...group(), archivedAt: 1_000 });
    expect(host.querySelector('[data-testid="archived-composer"]')?.textContent).toContain("archived");
  });

  it("does not render a textbox in an archived channel, even for a manager", () => {
    render({ ...group({ read: true, post: true, talk_to_agents: true, manage_channels: true }), archivedAt: 1_000 });
    expect(host.querySelector('[data-testid="archived-composer"]')).not.toBeNull();
    expect(host.querySelector("textarea, input[type=text]")).toBeNull();
  });
});