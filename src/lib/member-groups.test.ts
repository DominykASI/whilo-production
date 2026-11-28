import { describe, expect, it } from "vitest";
import { memberCount, memberGroups, memberRoleColor, type ChannelMember } from "@/lib/member-groups";
import type { Role } from "@/lib/roles";

const role = (over: Partial<Role>): Role => ({
  id: "r", kind: "custom", name: "Role", icon: "shield", color: "blue",
  position: 0, permissions: [], mentionable: true, hoist: false, people: 0, editable: true, givable: true, ...over,
});
type Person = Extract<ChannelMember, { kind: "person" }>;
type Agent = Extract<ChannelMember, { kind: "agent" }>;
const person = (over: Partial<Person> & { name: string; userId: string }): Person => ({ kind: "person", role: "member", ...over });
const agent = (over: Partial<Agent> & { name: string; id: string }): Agent => ({ kind: "agent", ...over });

describe("memberGroups", () => {
  it("puts the owners first and everyone else in the fallback groups", () => {
    const groups = memberGroups({
      people: [person({ userId: "u1", name: "Ada", role: "owner", presence: "online" }), person({ userId: "u2", name: "Bo", presence: "online" })],
      agents: [],
      roles: [],
    });
    expect(groups.map((g) => g.key)).toEqual(["owner", "online"]);
  });

  it("hoists a role and files people under their best hoisted role", () => {
    const senior = role({ id: "senior", name: "Senior", hoist: true, position: 1 });
    const junior = role({ id: "junior", name: "Junior", hoist: true, position: 2 });
    const groups = memberGroups({
      people: [person({ userId: "u1", name: "Ada", roleIds: ["senior", "junior"], presence: "online" })],
      agents: [],
      roles: [senior, junior],
    });
    expect(groups.find((g) => g.key === "role:senior")?.rows).toHaveLength(1);
    expect(groups.find((g) => g.key === "role:junior")).toBeUndefined();
  });

  it("does not hoist the everyone role", () => {
    const groups = memberGroups({
      people: [person({ userId: "u1", name: "Ada", roleIds: ["everyone"], presence: "online" })],
      agents: [],
      roles: [role({ id: "everyone", kind: "everyone", hoist: true })],
    });
    expect(groups.every((g) => !g.key.startsWith("role:"))).toBe(true);
  });

  it("lists busy agents before idle ones", () => {
    const groups = memberGroups({
      people: [],
      agents: [agent({ id: "a1", name: "Idle" }), agent({ id: "a2", name: "Busy", busy: true })],
      roles: [],
    });
    expect(groups.find((g) => g.key === "agents")?.rows.map((r) => r.name)).toEqual(["Busy", "Idle"]);
  });

  it("files agents that are off under Offline by name with offline people", () => {
    const groups = memberGroups({
      people: [person({ userId: "u1", name: "Zoe", presence: "offline" })],
      agents: [agent({ id: "a1", name: "Alan", off: true })],
      roles: [],
    });
    expect(groups.find((g) => g.key === "offline")?.rows.map((r) => r.name)).toEqual(["Alan", "Zoe"]);
  });

  it("drops empty groups", () => {
    const groups = memberGroups({ people: [person({ userId: "u1", name: "Ada", presence: "online" })], agents: [], roles: [] });
    expect(groups.some((g) => g.rows.length === 0)).toBe(false);
  });

  it("shows a person once even when matched by multiple hoisted roles", () => {
    const a = role({ id: "a", hoist: true, position: 1 });
    const b = role({ id: "b", hoist: true, position: 2 });
    const groups = memberGroups({ people: [person({ userId: "u1", name: "Ada", roleIds: ["a", "b"], presence: "online" })], agents: [], roles: [a, b] });
    expect(memberCount(groups)).toBe(1);
  });
});

describe("memberRoleColor", () => {
  it("gives an owner the owners' mark", () => {
    expect(memberRoleColor({ role: "owner" }, [])).toBe("violet");
  });

  it("gives a person their highest custom role's color", () => {
    const roles = [role({ id: "low", color: "green", position: 5 }), role({ id: "high", color: "red", position: 1 })];
    expect(memberRoleColor({ role: "member", roleIds: ["low", "high"] }, roles)).toBe("red");
  });

  it("returns undefined for someone with no custom role", () => {
    expect(memberRoleColor({ role: "member", roleIds: [] }, [role({ id: "x" })])).toBeUndefined();
  });
});