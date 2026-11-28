import { describe, expect, it } from "vitest";

import {
  baseChannelPermissions,
  overrideFor,
  overrideHasKeys,
  personKey,
  targetResolution,
  withKeyVerdict,
  withoutOverride,
} from "@/lib/channel-access-targets";
import type { Role } from "@/lib/roles";
import type { ChannelOverride } from "@/lib/channel-permissions";

const role = (over: Partial<Role>): Role => ({
  id: "r",
  kind: "custom",
  name: "Role",
  icon: "shield",
  color: "#888",
  position: 10,
  permissions: [],
  mentionable: false,
  hoist: false,
  people: 0,
  editable: true,
  givable: true,
  ...over,
});

const EVERYONE = role({
  id: "everyone",
  name: "Everyone",
  kind: "everyone",
  position: 0,
  permissions: ["post", "talk_to_agents"],
});
const CREW = role({ id: "crew", name: "Crew", permissions: ["post", "manage_channels"] });
const roles = [EVERYONE, CREW];

const deny = (target: ChannelOverride["target"], id: string | undefined, keys: string[]): ChannelOverride => ({
  target,
  id,
  allow: [],
  deny: keys as ChannelOverride["deny"],
});

describe("overrideFor", () => {
  const overrides = [deny("everyone", undefined, ["post"]), deny("role", "crew", ["read"]), deny("person", "Ana@X.com", ["read"])];

  it("finds everyone's exception", () => {
    expect(overrideFor(overrides, { target: "everyone" })?.deny).toEqual(["post"]);
  });
  it("finds a role's exception by id", () => {
    expect(overrideFor(overrides, { target: "role", id: "crew" })?.deny).toEqual(["read"]);
  });
  it("finds a person's exception case-insensitively, as the server's member key is", () => {
    expect(overrideFor(overrides, { target: "person", id: "ana@x.com" })?.deny).toEqual(["read"]);
  });
  it("misses a target the channel does not name", () => {
    expect(overrideFor(overrides, { target: "role", id: "other" })).toBeUndefined();
  });
});

describe("withKeyVerdict", () => {
  it("adds an exception for a target that had none", () => {
    const next = withKeyVerdict([], { target: "person", id: "ana@x.com" }, "post", "deny");
    expect(next).toEqual([{ target: "person", id: "ana@x.com", allow: [], deny: ["post"] }]);
  });

  it("moves a key between allow and deny on the same exception", () => {
    const first = withKeyVerdict([], { target: "role", id: "crew" }, "post", "allow");
    const next = withKeyVerdict(first, { target: "role", id: "crew" }, "post", "deny");
    expect(next).toEqual([{ target: "role", id: "crew", allow: [], deny: ["post"] }]);
  });

  it("drops the exception when its last key goes back to inherit", () => {
    const first = withKeyVerdict([], { target: "everyone" }, "read", "deny");
    expect(withKeyVerdict(first, { target: "everyone" }, "read", "inherit")).toEqual([]);
  });

  it("keeps the exception while another key still decides", () => {
    let next = withKeyVerdict([], { target: "everyone" }, "read", "deny");
    next = withKeyVerdict(next, { target: "everyone" }, "post", "allow");
    next = withKeyVerdict(next, { target: "everyone" }, "read", "inherit");
    expect(next).toEqual([{ target: "everyone", id: undefined, allow: ["post"], deny: [] }]);
  });
});

describe("withoutOverride", () => {
  it("removes only the named target's exception", () => {
    const overrides = [deny("everyone", undefined, ["post"]), deny("role", "crew", ["read"])];
    expect(withoutOverride(overrides, { target: "role", id: "crew" })).toEqual([overrides[0]]);
  });
});

describe("overrideHasKeys", () => {
  it("is false for an empty or missing exception", () => {
    expect(overrideHasKeys(undefined)).toBe(false);
    expect(overrideHasKeys({ target: "everyone", allow: [], deny: [] })).toBe(false);
    expect(overrideHasKeys(deny("everyone", undefined, ["post"]))).toBe(true);
  });
});

describe("baseChannelPermissions", () => {
  it("is everyone's grants plus read", () => {
    const base = baseChannelPermissions(roles);
    expect(base.has("read")).toBe(true);
    expect(base.has("post")).toBe(true);
    expect(base.has("talk_to_agents")).toBe(true);
    expect(base.has("manage_channels")).toBe(false);
  });
});

describe("targetResolution", () => {
  it("resolves everyone over the base permissions with no exceptions", () => {
    const resolved = targetResolution(roles, [], { target: "everyone" });
    expect(resolved).toEqual({ read: true, post: true, talk_to_agents: true, manage_channels: false });
  });

  it("applies everyone's deny to everyone and to a role that does not answer", () => {
    const overrides = [deny("everyone", undefined, ["post"])];
    expect(targetResolution(roles, overrides, { target: "everyone" }).post).toBe(false);
    expect(targetResolution(roles, overrides, { target: "role", id: "crew" }).post).toBe(false);
  });

  it("lets a role's allow beat everyone's deny, Discord's order", () => {
    const overrides = [deny("everyone", undefined, ["post"]), { target: "role", id: "crew", allow: ["post"], deny: [] }];
    expect(targetResolution(roles, overrides, { target: "role", id: "crew" }).post).toBe(true);
    expect(targetResolution(roles, overrides, { target: "role", id: "other" }).post).toBe(false);
  });

  it("gives a role its own grants on top of everyone's", () => {
    const resolved = targetResolution(roles, [], { target: "role", id: "crew" });
    expect(resolved.manage_channels).toBe(true);
    // talk_to_agents comes from everyone's grants, which every member holds.
    expect(resolved.talk_to_agents).toBe(true);
  });

  it("resolves a person over their own exception, their roles' and everyone's", () => {
    const overrides = [
      deny("everyone", undefined, ["post"]),
      { target: "role", id: "crew", allow: ["post"], deny: [] },
      deny("person", "ana@x.com", ["read"]),
    ];
    const ana = targetResolution(roles, overrides, { target: "person", id: "Ana@X.com" }, ["crew"]);
    expect(ana.read).toBe(false);
    expect(ana.post).toBe(true);
    const bob = targetResolution(roles, overrides, { target: "person", id: "bob@x.com" }, []);
    expect(bob.read).toBe(true);
    expect(bob.post).toBe(false);
  });

  it("folds person keys the way the server's member key does", () => {
    expect(personKey("  Ana@X.COM ")).toBe("ana@x.com");
  });
});
