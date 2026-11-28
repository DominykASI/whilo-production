// The send guard is the server half of the channel exceptions. The client hides the composer; this refuses the
// request a hidden composer would never have sent. The tests pin the two properties that matter: a `deny` on
// `post` closes the channel, and an owner is never closed out of their own workspace.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const roles: Array<{ id: string; kind: "custom" | "everyone"; holders: string[] }> = [];

vi.mock("./team-roles.ts", () => ({ readRoles: () => roles }));

const { callerVerdict, channelAllows, channelRefusal, memberRoleIds, workspacePermissions } = await import("./channel-access-guard.ts");

import type { GroupRecord } from "./store.ts";

const group = (overrides: GroupRecord["channelOverrides"]): GroupRecord =>
  ({ id: "g1", name: "dev", channelOverrides: overrides }) as unknown as GroupRecord;

const owner = { memberKey: "owner@team.test", ownerOrAdmin: true };
const member = { memberKey: "ana@team.test", ownerOrAdmin: false };

beforeEach(() => {
  roles.length = 0;
});

afterEach(() => {
  roles.length = 0;
});

describe("workspacePermissions", () => {
  it("gives every member read, post and talk_to_agents", () => {
    expect([...workspacePermissions(member)].sort()).toEqual(["post", "read", "talk_to_agents"]);
  });

  it("adds administrator and manage_channels for an owner", () => {
    expect([...workspacePermissions(owner)].sort()).toEqual(["administrator", "manage_channels", "post", "read", "talk_to_agents"]);
  });
});

describe("memberRoleIds", () => {
  it("always includes the base role", () => {
    expect(memberRoleIds("ana@team.test")).toEqual(["everyone"]);
  });

  it("adds each custom role naming the member", () => {
    roles.push({ id: "design", kind: "custom", holders: ["ana@team.test"] });
    roles.push({ id: "sales", kind: "custom", holders: ["bo@team.test"] });
    expect(memberRoleIds("ana@team.test")).toEqual(["everyone", "design"]);
  });

  it("gives a caller with no team identity only the base role", () => {
    expect(memberRoleIds(null)).toEqual(["everyone"]);
  });
});

describe("channelAllows", () => {
  it("lets a member post in a channel with no exceptions", () => {
    expect(channelAllows(group(undefined), member, "post")).toBe(true);
  });

  it("closes posting when everyone is denied", () => {
    expect(channelAllows(group([{ target: "everyone", allow: [], deny: ["post"] }]), member, "post")).toBe(false);
  });

  it("re-opens posting for the role that is allowed over everyone's deny", () => {
    roles.push({ id: "design", kind: "custom", holders: ["ana@team.test"] });
    const g = group([
      { target: "everyone", allow: [], deny: ["post"] },
      { target: "role", id: "design", allow: ["post"], deny: [] },
    ]);
    expect(channelAllows(g, member, "post")).toBe(true);
  });

  it("lets a person's own exception beat their role's allow", () => {
    roles.push({ id: "design", kind: "custom", holders: ["ana@team.test"] });
    const g = group([
      { target: "role", id: "design", allow: ["post"], deny: [] },
      { target: "person", id: "ana@team.test", allow: [], deny: ["post"] },
    ]);
    expect(channelAllows(g, member, "post")).toBe(false);
  });

  it("never closes out an owner", () => {
    const g = group([{ target: "everyone", allow: [], deny: ["post", "manage_channels"] }]);
    expect(channelAllows(g, owner, "post")).toBe(true);
    expect(channelAllows(g, owner, "manage_channels")).toBe(true);
  });

  it("does not let a channel take away manage_channels granted in the workspace", () => {
    const g = group([{ target: "everyone", allow: [], deny: ["manage_channels"] }]);
    expect(channelAllows(g, owner, "manage_channels")).toBe(true);
  });

  it("denies reaching agents without denying posting", () => {
    const g = group([{ target: "everyone", allow: [], deny: ["talk_to_agents"] }]);
    expect(channelAllows(g, member, "post")).toBe(true);
    expect(channelAllows(g, member, "talk_to_agents")).toBe(false);
  });
});

describe("channelRefusal", () => {
  it("passes a permitted send", () => {
    expect(channelRefusal(group(undefined), member, "post")).toBeNull();
  });

  it("refuses a denied send with a 403 and a per-key reason", () => {
    const g = group([{ target: "everyone", allow: [], deny: ["post"] }]);
    const refusal = channelRefusal(g, member, "post");
    expect(refusal?.status).toBe(403);
    expect(refusal?.error).toContain("post");
  });

  it("names the manage key in its own refusal", () => {
    const g = group([{ target: "person", id: "ana@team.test", allow: [], deny: ["manage_channels"] }]);
    expect(channelRefusal(g, member, "manage_channels")?.error).toContain("manage");
  });

  it("closes the transcript when read is denied", () => {
    const g = group([{ target: "everyone", allow: [], deny: ["read"] }]);
    const refusal = channelRefusal(g, member, "read");
    expect(refusal?.status).toBe(403);
    expect(refusal?.error).toContain("read");
  });

  it("never closes an owner out of reading", () => {
    const g = group([{ target: "everyone", allow: [], deny: ["read"] }]);
    expect(channelRefusal(g, owner, "read")).toBeNull();
  });
});
describe("callerVerdict", () => {
  it("says nothing about a channel with no exceptions", () => {
    expect(callerVerdict(group(undefined), member)).toBeUndefined();
    expect(callerVerdict(group([]), member)).toBeUndefined();
  });

  it("reports every key for a configured channel", () => {
    expect(callerVerdict(group([{ target: "everyone", allow: [], deny: ["post"] }]), member)).toEqual({
      read: true,
      post: false,
      talk_to_agents: true,
      manage_channels: false,
    });
  });

  it("tells an owner they still hold every key in a locked channel", () => {
    const g = group([{ target: "everyone", allow: [], deny: ["read", "post", "talk_to_agents", "manage_channels"] }]);
    expect(callerVerdict(g, owner)).toEqual({ read: true, post: true, talk_to_agents: true, manage_channels: true });
  });

  it("agrees with channelAllows for each key", () => {
    roles.push({ id: "design", kind: "custom", holders: ["ana@team.test"] });
    const g = group([
      { target: "everyone", allow: [], deny: ["post"] },
      { target: "role", id: "design", allow: ["post"], deny: ["manage_channels"] },
    ]);
    const verdict = callerVerdict(g, member)!;
    for (const key of ["post", "talk_to_agents", "manage_channels"] as const) {
      expect(verdict[key]).toBe(channelAllows(g, member, key));
    }
  });
});
