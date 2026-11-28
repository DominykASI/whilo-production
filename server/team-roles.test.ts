import { rmSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";

import { baseRole, orderRoles, permissionsOf, readRoles, rolesOfMember, TEAM_ROLES_FILE, writeRoles, type StoredRole } from "./team-roles.ts";

const role = (over: Partial<StoredRole> & { id: string }): StoredRole => ({
  kind: "custom",
  name: over.id,
  icon: "users",
  color: "graphite",
  position: 0,
  permissions: [],
  mentionable: false,
  hoist: false,
  holders: [],
  ...over,
});

describe("orderRoles", () => {
  it("ranks customs top-first and always puts the base role last", () => {
    const ordered = orderRoles([baseRole(), role({ id: "b", position: 5 }), role({ id: "a", position: 1 })]);
    expect(ordered.map((r) => r.id)).toEqual(["a", "b", "everyone"]);
    expect(ordered.map((r) => r.position)).toEqual([0, 1, 2]);
  });

  it("invents a base role when the list has none", () => {
    const ordered = orderRoles([role({ id: "a" })]);
    expect(ordered.at(-1)?.kind).toBe("everyone");
  });
});

describe("rolesOfMember", () => {
  const roles = [
    role({ id: "admins", holders: ["Ada@Example.com"] }),
    role({ id: "devs", holders: ["grace@example.com"] }),
    baseRole(),
  ];

  it("includes the base role and only the custom roles a member holds, case-insensitively", () => {
    expect(rolesOfMember(roles, "ada@example.com").map((r) => r.id).sort()).toEqual(["admins", "everyone"]);
    expect(rolesOfMember(roles, "nobody@example.com").map((r) => r.id)).toEqual(["everyone"]);
  });

  it("gives an unnamed member no roles at all", () => {
    expect(rolesOfMember(roles, "  ")).toEqual([]);
  });
});

describe("permissionsOf", () => {
  it("unions the keys of every role a member holds", () => {
    const roles = [role({ id: "a", permissions: ["post"], holders: ["x@y.z"] }), role({ id: "b", permissions: ["invite_people"], holders: ["x@y.z"] }), baseRole()];
    expect(permissionsOf(roles, "x@y.z").sort()).toEqual(["invite_people", "post", "talk_to_agents", "upload_files"].sort());
  });

  it("collapses to administrator alone, because it already implies the rest", () => {
    const roles = [role({ id: "a", permissions: ["administrator", "post"], holders: ["x@y.z"] }), baseRole()];
    expect(permissionsOf(roles, "x@y.z")).toEqual(["administrator"]);
  });
});

describe("persistence", () => {
  beforeEach(() => {
    rmSync(TEAM_ROLES_FILE, { force: true });
  });

  it("round-trips through the file and normalizes rank order", () => {
    const written = writeRoles([role({ id: "z", position: 9 }), role({ id: "y", position: 2 }), baseRole()]);
    expect(written.map((r) => r.id)).toEqual(["y", "z", "everyone"]);
    expect(readRoles().map((r) => r.id)).toEqual(["y", "z", "everyone"]);
  });

  it("refuses a list without exactly one base role", () => {
    expect(() => writeRoles([role({ id: "a" })])).toThrow(/base role/);
  });
});