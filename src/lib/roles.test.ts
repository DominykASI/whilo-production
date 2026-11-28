import { describe, expect, it } from "vitest";

import {
  COMPUTER_KEYS,
  COMPUTERS_ROW,
  areaRows,
  can,
  channelLeavers,
  computerChoice,
  grants,
  holdersAfter,
  holdersOf,
  holdsAll,
  levelOn,
  levelOf,
  levelOptions,
  membersWith,
  newRoleInput,
  rankOf,
  removes,
  roleLock,
  rowState,
  sortRoles,
  summaryKeys,
  withComputerLevel,
  withRow,
  withRowHolders,
  type Member,
  type PermissionArea,
  type Role,
} from "./roles";

function role(over: Partial<Role> & Pick<Role, "id" | "permissions">): Role {
  return {
    kind: "custom",
    name: over.id,
    icon: "bolt",
    color: "graphite",
    position: 1,
    mentionable: false,
    hoist: false,
    people: 0,
    editable: true,
    givable: true,
    ...over,
  };
}

const everyone = role({ id: "everyone", kind: "everyone", name: "Todos", position: 999, permissions: ["post", "talk_to_agents"] });

const AREA: PermissionArea = { id: "chat", use: ["post", "create_channels"], keys: ["post", "create_channels", "manage_channels", "mention_everyone"] };

describe("grants", () => {
  it("spreads administrator out into every other key", () => {
    const keys = grants(["administrator"]);
    expect(keys.has("post")).toBe(true);
    expect(keys.has("manage_roles")).toBe(true);
    expect(keys.has("administrator")).toBe(true);
  });

  it("adds each computer key's implications", () => {
    const keys = grants(["control_computers"]);
    expect(keys.has("control_browsers")).toBe(true);
    expect(keys.has("own_computers")).toBe(true);
    expect(keys.has("own_browsers")).toBe(true);
  });

  it("leaves an ordinary key alone", () => {
    expect([...grants(["post"])]).toEqual(["post"]);
  });
});

describe("can", () => {
  it("is true only when the folded membership lists the key", () => {
    expect(can({ permissions: ["post"] }, "post")).toBe(true);
    expect(can({ permissions: ["post"] }, "manage_roles")).toBe(false);
    expect(can(null, "post")).toBe(false);
    expect(can(undefined, "read")).toBe(false);
  });
});

describe("computers ladder", () => {
  it("gives everyone the own_* keys and a custom role the control_* keys", () => {
    expect(withComputerLevel(everyone, "full")).toContain("own_computers");
    expect(withComputerLevel(role({ id: "mod", permissions: [] }), "full")).toContain("control_computers");
  });

  it("keeps the rest of the keys when the level changes", () => {
    const keys = withComputerLevel(role({ id: "mod", permissions: ["post", "control_browsers"] }), "none");
    expect(keys).toEqual(["post"]);
  });

  it("reads the level back through the implications", () => {
    expect(levelOn(["control_computers"], COMPUTERS_ROW)).toBe(4);
    expect(levelOn(["own_browsers"], COMPUTERS_ROW)).toBe(1);
    expect(levelOn(["post"], COMPUTERS_ROW)).toBe(0);
  });

  it("never offers a level below what everyone already gives", () => {
    const choice = computerChoice(role({ id: "mod", permissions: ["own_browsers"] }), everyone);
    expect(choice.options).toEqual(["none", "browser", "full"]);
  });
});

describe("rows", () => {
  it("folds the four computer keys into one row", () => {
    const rows = areaRows({ keys: ["own_browsers", "own_computers", "control_browsers", "control_computers", "post"] });
    expect(rows).toEqual([COMPUTERS_ROW, "post"]);
  });

  it("sets a row without touching the others", () => {
    expect(withRow(["post", "manage_channels"], "manage_channels", 0)).toEqual(["post"]);
    expect(withRow([], "post", 1)).toEqual(["post"]);
    expect(withRow(["own_browsers"], COMPUTERS_ROW, 4)).toEqual(["control_computers"]);
  });

  it("reports own, everyone's, and the effective level", () => {
    const state = rowState(role({ id: "mod", permissions: [] }), everyone, "post");
    expect(state).toEqual({ own: 0, everyone: 1, level: 1, fromEveryone: true });
  });
});

describe("withRowHolders", () => {
  it("sets everyone and the listed roles and zeroes the rest", () => {
    const mod = role({ id: "mod", permissions: ["manage_channels"] });
    const other = role({ id: "other", permissions: ["manage_channels"] });
    const next = withRowHolders([everyone, mod, other], "manage_channels", { everyone: 0, roles: [{ id: "mod", level: 1 }] });
    const byId = new Map(next.map((r) => [r.id, r]));
    expect(byId.get("mod")?.permissions).toContain("manage_channels");
    expect(byId.get("other")?.permissions).not.toContain("manage_channels");
  });

  it("leaves a role above the viewer and an administrator role untouched", () => {
    const above = role({ id: "above", permissions: ["post"], editable: false });
    const admin = role({ id: "admin", permissions: ["administrator"] });
    const next = withRowHolders([everyone, above, admin], "post", { everyone: 0, roles: [] });
    const byId = new Map(next.map((r) => [r.id, r]));
    expect(byId.get("above")?.permissions).toContain("post");
    expect(byId.get("admin")?.permissions).toContain("administrator");
  });
});

describe("holdersAfter", () => {
  it("names who loses and who gains the row", () => {
    const mod = role({ id: "mod", permissions: ["manage_channels"] });
    const people: Member[] = [
      { userId: "a", name: "A", role: "member", roleIds: ["mod"] },
      { userId: "b", name: "B", role: "member", roleIds: [] },
    ];
    const { losing, gaining } = holdersAfter(people, [everyone, mod], "manage_channels", {
      everyone: 0,
      roles: [{ id: "mod", level: 0 }],
    });
    expect(losing).toHaveLength(1);
    expect(gaining).toEqual([]);
  });
});

describe("levels and summary", () => {
  it("reads an area's level", () => {
    expect(levelOf(role({ id: "a", permissions: ["post", "create_channels"] }), AREA, everyone)).toBe("use");
    expect(levelOf(role({ id: "b", permissions: ["post", "create_channels", "manage_channels", "mention_everyone"] }), AREA, everyone)).toBe("manage");
    expect(levelOf(everyone, AREA, everyone)).toBe("custom");
  });

  it("offers use only when it beats everyone", () => {
    expect(levelOptions(role({ id: "a", permissions: [] }), AREA, everyone)).toEqual(["none", "use", "manage"]);
    const allUseInEveryone = role({ id: "everyone", kind: "everyone", name: "Todos", position: 9, permissions: ["post", "create_channels"] });
    expect(levelOptions(role({ id: "b", permissions: [] }), AREA, allUseInEveryone)).toEqual(["none", "manage"]);
  });

  it("summarizes a role past everyone, administrator standing alone", () => {
    const mod = role({ id: "mod", permissions: ["post", "manage_channels"] });
    expect(summaryKeys(mod, everyone)).toEqual(["manage_channels"]);
    expect(summaryKeys(role({ id: "admin", permissions: ["administrator"] }), everyone)).toEqual(["administrator"]);
  });
});

describe("rank and control", () => {
  it("ranks an owner above all and a member by their best role", () => {
    const top = role({ id: "top", position: 0, permissions: [] });
    const low = role({ id: "low", position: 5, permissions: [] });
    expect(rankOf({ role: "owner", roleIds: [] }, [top, low])).toBe(-1);
    expect(rankOf({ role: "member", roleIds: ["low", "top"] }, [top, low])).toBe(0);
    expect(rankOf({ role: "member", roleIds: [] }, [top, low])).toBe(Number.POSITIVE_INFINITY);
  });

  it("lets the viewer remove only someone below them they may manage", () => {
    const viewer = { role: "member", userId: "me", rank: 1, permissions: ["manage_members"] };
    const below = { userId: "them", role: "member" as const, roleIds: ["low"] as string[] };
    expect(removes(viewer, below, [role({ id: "low", position: 5, permissions: [] })])).toBe(true);
    expect(removes(viewer, { userId: "me", role: "member" as const, roleIds: [] }, [])).toBe(false);
  });

  it("says why a role is locked", () => {
    expect(roleLock({ role: "member", permissions: ["manage_roles"] }, { editable: true, position: 1 })).toBe(null);
    expect(roleLock({ role: "member", permissions: [] }, { editable: false, position: 1 })).toBe("noPermission");
    expect(roleLock({ role: "owner", permissions: ["manage_roles"] }, { editable: false, position: 1 })).toBe("above");
  });

  it("only lets someone give a role whose keys they hold", () => {
    expect(holdsAll({ role: "owner" }, ["manage_billing"])).toBe(true);
    expect(holdsAll({ role: "member", permissions: ["control_computers"] }, ["own_browsers"])).toBe(true);
    expect(holdsAll({ role: "member", permissions: ["post"] }, ["manage_billing"])).toBe(false);
  });
});

describe("channel reach", () => {
  it("takes members out of a channel limited to a role they lose", () => {
    const mod = role({ id: "mod", position: 1, permissions: [] });
    const other = role({ id: "other", position: 2, permissions: [] });
    const people: Member[] = [
      { userId: "a", name: "A", role: "member", roleIds: ["mod"] },
      { userId: "b", name: "B", role: "member", roleIds: ["mod", "other"] },
    ];
    const { leave } = channelLeavers(
      { visibility: "private", audienceRoleIds: ["mod"] },
      { visibility: "private", audienceRoleIds: ["other"] },
      ["a", "b"],
      people,
      [mod, other],
    );
    expect(leave.map((p) => p.userId)).toEqual(["a"]);
  });

  it("takes nobody out when the channel goes public", () => {
    const mod = role({ id: "mod", position: 1, permissions: [] });
    const people: Member[] = [{ userId: "a", name: "A", role: "member", roleIds: ["mod"] }];
    const { leave } = channelLeavers(
      { visibility: "private", audienceRoleIds: ["mod"] },
      { visibility: "public", audienceRoleIds: [] },
      ["a"],
      people,
      [mod],
    );
    expect(leave).toEqual([]);
  });
});

describe("membership helpers", () => {
  it("names who holds a role, everyone holding it trivially", () => {
    const mod = role({ id: "mod", position: 1, permissions: [] });
    const people: Member[] = [
      { userId: "a", name: "A", role: "member", roleIds: ["mod"] },
      { userId: "b", name: "B", role: "member", roleIds: [] },
    ];
    expect(membersWith(mod, people).map((p) => p.userId)).toEqual(["a"]);
    expect(membersWith(everyone, people).map((p) => p.userId)).toEqual(["a", "b"]);
  });

  it("names who holds a permission, owners always", () => {
    const mod = role({ id: "mod", position: 1, permissions: ["manage_channels"] });
    const people = [
      { userId: "owner", name: "O", role: "owner" as const, roleIds: [] as string[] },
      { userId: "a", name: "A", role: "member" as const, roleIds: ["mod"] as string[] },
      { userId: "b", name: "B", role: "member" as const, roleIds: [] as string[] },
    ];
    expect(holdersOf(people, [everyone, mod], "manage_channels").map((p) => p.userId)).toEqual(["owner", "a"]);
  });

  it("sorts top first with everyone last", () => {
    const top = role({ id: "top", position: 0, permissions: [] });
    const low = role({ id: "low", position: 5, permissions: [] });
    expect(sortRoles([everyone, low, top]).map((r) => r.id)).toEqual(["top", "low", "everyone"]);
  });
});

describe("templates", () => {
  it("starts a role from a template's keys", () => {
    expect(newRoleInput("Mod", "mod", []).permissions).toEqual(["create_channels", "manage_channels", "manage_members"]);
  });

  it("copies another role's keys and look", () => {
    const source = role({ id: "src", permissions: ["post"], icon: "code", color: "indigo" });
    const input = newRoleInput("Copy", "copy:src", [source]);
    expect(input.permissions).toEqual(["post"]);
    expect(input.icon).toBe("code");
    expect(input.color).toBe("indigo");
  });

  it("keeps the computers' keys out of the plain row list", () => {
    expect(areaRows({ keys: [...COMPUTER_KEYS] })).toEqual([COMPUTERS_ROW]);
  });
});
