// Roles and permissions: who may do what in a workspace, and who sees which channel.
//
// A team grows past the point where every member should hold every key. Discord solved this with roles: named sets of
// permissions a person holds, ranked, with a base "everyone" everybody gets. We borrow that model wholesale, but keep
// it honest to this product: the roles a person holds decide the three things that actually matter here — what they
// may do (post, manage channels, talk to agents, control computers, spend), who sees a channel, and who can be
// reached. The server resolves a person's permissions and sends them down; every function here is the client's mirror
// of that resolution, pure and free of React, so the UI can hide what isn't allowed before the server checks it again.

/** Every permission key a role may hold. `administrator` implies all the others (see `grants`). */
export type RolePermission =
  | "administrator"
  | "post"
  | "create_channels"
  | "mention_everyone"
  | "manage_channels"
  | "talk_to_agents"
  | "view_all_agents"
  | "assign_work"
  | "manage_routines"
  | "approve_actions"
  | "create_agents"
  | "manage_agents"
  | "pair_computers"
  | "own_browsers"
  | "own_computers"
  | "control_browsers"
  | "control_computers"
  | "manage_connectors"
  | "manage_credentials"
  | "upload_files"
  | "review_memory"
  | "invite_people"
  | "view_usage"
  | "view_audit"
  | "configure"
  | "manage_members"
  | "manage_roles"
  | "manage_billing";

/** A way into a read: any member, or the owners alone. */
export type Permission = RolePermission | "read" | "manage_owners";

/** A role as the workspace holds it: `everyone` is the base every member gets, always last; everything else is custom. */
export interface Role {
  id: string;
  /** `everyone`: the base ("Todos"), never deleted and never given. */
  kind: "custom" | "everyone";
  name: string;
  /** One of `ROLE_ICONS`. */
  icon: string;
  /** The role's mark color. */
  color: string;
  /** 0 is the highest rank; a person outranks someone whose best role sits below theirs. */
  position: number;
  /** Its keys; `administrator` grants every other one. */
  permissions: string[];
  mentionable: boolean;
  /** Show its holders apart in the member list, as Discord hoists roles. */
  hoist: boolean;
  /** How many people hold it (unused for `everyone`). */
  people: number;
  /** Whether the viewer may change it (they manage roles and it sits below their own). */
  editable: boolean;
  /** Whether the viewer may give it to people (it sits below their own). */
  givable: boolean;
}

/** A member of the workspace, as the viewer sees them. */
export interface Member {
  userId: string;
  name: string;
  role: "owner" | "admin" | "member" | "outside";
  roleIds?: string[];
  permissions?: readonly string[];
  pictureUrl?: string;
}

/** The keys a permission area offers: its `use` subset and every key (its `manage` level). */
export interface PermissionArea {
  id: string;
  use: string[];
  keys: string[];
}

/** Who holds one permission row when it is saved: `everyone`'s level and each listed role's. Every other role the
 * sender may change drops to 0; a level is 0 or 1, or a step of the computers' ladder (0 to 4). */
export interface RowHolders {
  everyone: number;
  roles: { id: string; level: number }[];
}

/** The keys the summary names first: what tells roles apart at a glance. */
export const SUMMARY_ORDER: readonly RolePermission[] = [
  "administrator",
  "approve_actions",
  "manage_agents",
  "control_computers",
  "control_browsers",
  "manage_connectors",
  "manage_credentials",
  "manage_members",
  "manage_roles",
  "view_usage",
  "configure",
  "view_audit",
  "manage_billing",
  "create_agents",
  "manage_channels",
  "mention_everyone",
  "manage_routines",
  "review_memory",
  "invite_people",
  "pair_computers",
  "own_computers",
  "own_browsers",
  "talk_to_agents",
  "view_all_agents",
  "assign_work",
  "post",
  "create_channels",
  "upload_files",
];

const ALL_KEYS = SUMMARY_ORDER.filter((key) => key !== "administrator");

/** The keys each computer key gives once you hold it (`IMPLIED` on the server). */
const IMPLIED: Record<string, readonly string[]> = {
  control_computers: ["control_browsers", "own_computers", "own_browsers"],
  control_browsers: ["own_computers", "own_browsers"],
  own_computers: ["own_browsers"],
};

/** Every key a set grants, with `administrator` spread out and each computer key's implications added. */
export function grants(keys: readonly string[]): Set<string> {
  const out = new Set(keys);
  if (out.has("administrator")) for (const key of ALL_KEYS) out.add(key);
  for (const key of [...out]) for (const implied of IMPLIED[key] ?? []) out.add(implied);
  return out;
}

/** Whether a folded-in membership may do `permission`. */
export const can = (member: { permissions?: readonly string[] } | null | undefined, permission: Permission) =>
  member?.permissions?.includes(permission) === true;

/** Whether the viewer sees a way into creating an agent. */
export const makesAgents = (member: { permissions?: readonly string[]; deletion?: unknown } | null | undefined) =>
  can(member, "create_agents") && !member?.deletion;

/** Whether the viewer sees a way into connecting a service. */
export const addsConnectors = (member: { permissions?: readonly string[]; deletion?: unknown } | null | undefined) =>
  can(member, "manage_connectors") && !member?.deletion;

/**
 * The computers' ladder, lowest first. `everyone` chooses for what is a person's own (their agents, the computers they
 * connected: the `own_*` keys); any other role chooses for every agent (`control_*`). One choice per role, not keys
 * one by one, because that is the only distinction the server enforces.
 */
export type ComputerLevel = "none" | "browser" | "full";
export const COMPUTER_KEYS: readonly string[] = ["own_browsers", "own_computers", "control_browsers", "control_computers"];
export const COMPUTERS_ROW = "computers";

const computerKeysOf = (role: Pick<Role, "kind">) =>
  isEveryone(role)
    ? ({ browser: "own_browsers", full: "own_computers" } as const)
    : ({ browser: "control_browsers", full: "control_computers" } as const);

const levelIn = (keys: Set<string>, role: Pick<Role, "kind">): ComputerLevel => {
  const chosen = computerKeysOf(role);
  return keys.has(chosen.full) ? "full" : keys.has(chosen.browser) ? "browser" : "none";
};

/** The role's computer level, and what `everyone` already gives it (below which nothing is offered). */
export function computerLevelOf(role: Role, everyone: Role | undefined) {
  return { level: levelIn(grants(role.permissions), role), base: levelIn(baseOf(role, everyone), role) };
}

const COMPUTER_LEVELS: readonly ComputerLevel[] = ["none", "browser", "full"];

/** The choice shown on the computers' row: the levels from what `everyone` already gives upward, and the one to show. */
export function computerChoice(role: Role, everyone: Role | undefined) {
  const { level, base } = computerLevelOf(role, everyone);
  const options = COMPUTER_LEVELS.slice(COMPUTER_LEVELS.indexOf(base));
  return {
    options,
    shown: options.includes(level) ? level : base,
    reach: isEveryone(role) ? ("own" as const) : ("every" as const),
  };
}

/** The role's keys with its computer level set, the rest untouched. */
export function withComputerLevel(role: Role, level: ComputerLevel): string[] {
  const keep = role.permissions.filter((key) => !COMPUTER_KEYS.includes(key));
  return level === "none" ? keep : [...keep, computerKeysOf(role)[level]];
}

/** An area's rows: its keys, with the four computer keys folded into one row in place of the first. */
export const areaRows = (area: Pick<PermissionArea, "keys">): string[] =>
  area.keys.flatMap((key) => (key === COMPUTER_KEYS[0] ? [COMPUTERS_ROW] : COMPUTER_KEYS.includes(key) ? [] : [key]));

/** The highest level a row can reach: 1 for an ordinary key, the last step for the computers. */
export const rowMax = (row: string) => (row === COMPUTERS_ROW ? COMPUTER_KEYS.length : 1);

/**
 * A set of keys' level on a row: 0 or 1 for a key, the computers' step (0 to 4). `administrator` is left out — what it
 * gives is not a role's own, and what is comes back when it goes off.
 */
export function levelOn(keys: readonly string[], row: string): number {
  const own = grants(keys.filter((key) => key !== "administrator"));
  if (row !== COMPUTERS_ROW) return own.has(row) ? 1 : 0;
  return COMPUTER_KEYS.reduce((step, key, index) => (own.has(key) ? index + 1 : step), 0);
}

/** `keys` with `row` set to `level` (the computers: only that step's key), the rest untouched. */
export function withRow(keys: readonly string[], row: string, level: number): string[] {
  const rowKeys = row === COMPUTERS_ROW ? COMPUTER_KEYS : [row];
  const key = row === COMPUTERS_ROW ? COMPUTER_KEYS[level - 1] : level > 0 ? row : undefined;
  return [...keys.filter((existing) => !rowKeys.includes(existing)), ...(key ? [key] : [])];
}

/**
 * A row on a role: its own level, `everyone`'s, and what its people actually get (the higher of the two).
 * `fromEveryone` says `everyone` gives at least as much, so the row shows the Todos chip and turning it off has to ask
 * "who may" instead of just clearing it. On `everyone` itself, its own level is both.
 */
export function rowState(role: Role, everyone: Role | undefined, row: string) {
  const own = levelOn(role.permissions, row);
  const base = isEveryone(role) ? own : everyone ? levelOn(everyone.permissions, row) : 0;
  return { own, everyone: base, level: Math.max(own, base), fromEveryone: base > 0 && base >= own };
}

const isAdmin = (role: Pick<Role, "kind" | "permissions">) => !isEveryone(role) && role.permissions.includes("administrator");

/**
 * The roles once a "who may" change is saved, as the server applies it: `everyone` at its level, each listed role at
 * its level, every other role the viewer may change at 0; roles above them and Administrator roles stay as they were.
 */
export function withRowHolders(roles: readonly Role[], row: string, holders: RowHolders): Role[] {
  const listed = new Map(holders.roles.map((entry) => [entry.id, entry.level]));
  return roles.map((role) => {
    if (!isEveryone(role) && (!role.editable || isAdmin(role))) return role;
    const level = isEveryone(role) ? holders.everyone : (listed.get(role.id) ?? 0);
    return { ...role, permissions: withRow(role.permissions, row, level) };
  });
}

/** A person's level on a row: an owner's is the highest, anyone else's the most `everyone` or a role of theirs gives. */
const memberLevel = (member: Pick<Member, "role" | "roleIds">, roles: readonly Role[], row: string) =>
  member.role === "owner"
    ? rowMax(row)
    : Math.max(
        0,
        ...roles
          .filter((role) => isEveryone(role) || (member.roleIds ?? []).includes(role.id))
          .map((role) => (isAdmin(role) ? rowMax(row) : levelOn(role.permissions, row))),
      );

/** Who a "who may" change takes the row from (or lowers on the computers' ladder), and who it gives it to. */
export function holdersAfter(
  members: readonly Pick<Member, "role" | "roleIds">[],
  roles: readonly Role[],
  row: string,
  holders: RowHolders,
) {
  const next = withRowHolders(roles, row, holders);
  const losing: Pick<Member, "role" | "roleIds">[] = [];
  const gaining: Pick<Member, "role" | "roleIds">[] = [];
  for (const member of members) {
    const was = memberLevel(member, roles, row);
    const now = memberLevel(member, next, row);
    if (now < was) losing.push(member);
    else if (now > was) gaining.push(member);
  }
  return { losing, gaining };
}

/** The rows a role adds past what `everyone` gives (for `everyone`, every row it holds). */
export const reachRows = (role: Role, everyone: Role | undefined, areas: readonly Pick<PermissionArea, "keys">[]) =>
  areas.flatMap(areaRows).filter((row) => {
    const state = rowState(role, everyone, row);
    return isEveryone(role) ? state.own > 0 : state.own > state.everyone;
  });

/** What a role adds, for its row in the list and its one-line glance ("+3 permissions · +2 channels"). */
export function reachOf(role: Role, everyone: Role | undefined, areas: readonly Pick<PermissionArea, "keys">[]) {
  return {
    all: isAdmin(role),
    permissions: reachRows(role, everyone, areas).length,
  };
}

/** The keys the summary names first for a role: its own keys past what `everyone` gives. `administrator` stands alone. */
export function summaryKeys(role: Role, everyone: Role | undefined): RolePermission[] {
  if (role.permissions.includes("administrator")) return ["administrator"];
  const base = baseOf(role, everyone);
  const own = new Set(role.permissions);
  return SUMMARY_ORDER.filter((key) => own.has(key) && !base.has(key));
}

export const isEveryone = (role: Pick<Role, "kind">) => role.kind === "everyone";
export const everyoneOf = (roles: readonly Role[]) => roles.find(isEveryone);

/** What `everyone` already gives, for a role that isn't it. */
const baseOf = (role: Role, everyone: Role | undefined) =>
  isEveryone(role) || !everyone ? new Set<string>() : grants(everyone.permissions);

/** Top first, `everyone` last. */
export const sortRoles = (roles: readonly Role[]) =>
  [...roles].sort(
    (left, right) =>
      (isEveryone(left) ? 1 : 0) - (isEveryone(right) ? 1 : 0) ||
      left.position - right.position ||
      left.name.localeCompare(right.name),
  );

/** A role's name on screen: `everyone` is always the shared word for it. */
export const roleName = (role: Pick<Role, "kind" | "name">, everyoneName: string) =>
  isEveryone(role) ? everyoneName : role.name;

/** An area's keys but the computers' (they get their own choice). */
const areaKeys = (area: PermissionArea) => area.keys.filter((key) => !COMPUTER_KEYS.includes(key));

/** The area's keys this role reaches, `everyone`'s included. */
export function areaReach(role: Role, area: PermissionArea, everyone: Role | undefined) {
  const own = grants(role.permissions);
  const base = baseOf(role, everyone);
  return areaKeys(area).filter((key) => own.has(key) || base.has(key));
}

const sameSet = (left: Set<string>, right: Set<string>) => left.size === right.size && [...left].every((x) => right.has(x));

/** An area's level for a role: nothing past `everyone`, its "use" keys, all of them, or a mix. */
export function levelOf(role: Role, area: PermissionArea, everyone: Role | undefined): "none" | "use" | "manage" | "custom" {
  const base = new Set(areaKeys(area).filter((key) => baseOf(role, everyone).has(key)));
  const reach = new Set(areaReach(role, area, everyone));
  if (sameSet(reach, base)) return "none";
  if (sameSet(reach, new Set([...base, ...area.use]))) return "use";
  if (sameSet(reach, new Set(areaKeys(area)))) return "manage";
  return "custom";
}

/** The levels to offer: "use" only shows when it gives more than `everyone` already does. */
export function levelOptions(role: Role, area: PermissionArea, everyone: Role | undefined): ("none" | "use" | "manage")[] {
  const base = baseOf(role, everyone);
  return area.use.some((key) => !base.has(key)) ? ["none", "use", "manage"] : ["none", "manage"];
}

/** A person's rank: their best role's position, or `Infinity` with none (an owner sits above all, at -1). */
export function rankOf(member: Pick<Member, "role" | "roleIds">, roles: readonly Role[]) {
  if (member.role === "owner") return -1;
  const mine = roles.filter((role) => !isEveryone(role) && (member.roleIds ?? []).includes(role.id));
  return mine.length ? Math.min(...mine.map((role) => role.position)) : Number.POSITIVE_INFINITY;
}

/** Whether the viewer may touch this person's roles (the server checks it again): someone below them, or themselves. */
export const isBelow = (
  viewer: { role: string; rank?: number | null; userId: string },
  member: Pick<Member, "userId" | "role" | "roleIds">,
  roles: readonly Role[],
) =>
  viewer.role === "owner" ||
  (member.role !== "owner" &&
    (member.userId === viewer.userId || rankOf(member, roles) > (viewer.rank ?? Number.POSITIVE_INFINITY)));

/** Whether the viewer may remove this member (the server checks it again): they manage members and outrank them. */
export const removes = (
  viewer: { role: string; rank?: number | null; userId: string; permissions?: readonly string[] },
  member: Pick<Member, "userId" | "role" | "roleIds">,
  roles: readonly Role[],
) => member.userId !== viewer.userId && can(viewer, "manage_members") && isBelow(viewer, member, roles);

/** Who may be made an owner: not one already, nor an outside collaborator. */
export const ownerCandidates = <P extends Pick<Member, "role">>(members: readonly P[]) =>
  members.filter((member) => member.role !== "owner");

/** Whether the viewer may leave: anyone but the workspace's last owner. */
export const leaves = (viewer: { role: string }, members: readonly Pick<Member, "role">[]) =>
  viewer.role !== "owner" || members.filter((member) => member.role === "owner").length > 1;

/** Whether the viewer holds every key of a role (an owner holds all): only then may they copy it or give it away. */
export function holdsAll(viewer: { role: string; permissions?: readonly string[] }, keys: readonly string[]) {
  if (viewer.role === "owner") return true;
  const mine = grants(viewer.permissions ?? []);
  return keys.every((key) => mine.has(key));
}

/** A person's roles, top first. */
export const rolesOf = (member: Pick<Member, "roleIds">, roles: readonly Role[]) =>
  sortRoles(roles.filter((role) => !isEveryone(role) && (member.roleIds ?? []).includes(role.id)));

/** Who holds a role (`everyone`: everybody). */
export const membersWith = <P extends Pick<Member, "roleIds">>(role: Role, members: readonly P[]) =>
  isEveryone(role) ? [...members] : members.filter((member) => (member.roleIds ?? []).includes(role.id));

/** Who holds a permission: the owners, and whoever has a role (or the `everyone` base) that grants it. */
export function holdersOf<P extends Pick<Member, "role" | "roleIds">>(
  members: readonly P[],
  roles: readonly Role[],
  permission: RolePermission,
): P[] {
  const granting = roles.filter((role) => grants(role.permissions).has(permission));
  return members.filter(
    (member) =>
      member.role === "owner" || granting.some((role) => isEveryone(role) || (member.roleIds ?? []).includes(role.id)),
  );
}

/** Why the viewer can't change a role, or null when they can: no permission, their own, or above them. */
export function roleLock(
  viewer: { role: string; rank?: number | null; permissions?: readonly string[] },
  role: Pick<Role, "editable" | "position">,
): "noPermission" | "own" | "above" | null {
  if (role.editable) return null;
  if (!can(viewer, "manage_roles")) return "noPermission";
  return viewer.role !== "owner" && viewer.rank === role.position ? "own" : "above";
}

/**
 * Who sees a channel: every member (public), the people of some roles, or only who is added. This is the client's
 * mirror of the server's channel reach, used to decide what the "who sees" control reads before a save.
 */
export type ChannelReach = { kind: "everyone" } | { kind: "roles"; roleIds: string[] } | { kind: "private" };

export const channelReach = (channel: { visibility: string; audienceRoleIds?: readonly string[] }): ChannelReach =>
  channel.visibility === "public"
    ? { kind: "everyone" }
    : channel.audienceRoleIds?.length
      ? { kind: "roles", roleIds: [...channel.audienceRoleIds] }
      : { kind: "private" };

/** Whether people holding `role` see a channel through it: a public one, or one limited to it (`everyone`: public). */
export const roleSees = (role: Pick<Role, "id" | "kind">, channel: { visibility: string; audienceRoleIds?: readonly string[] }) =>
  channel.visibility === "public" || (!isEveryone(role) && (channel.audienceRoleIds ?? []).includes(role.id));

/**
 * What changing a channel's roles does to people, so the dialog can warn before it saves: `leave`, its members taken
 * out (they hold a role it drops and none it keeps; its creator stays, and going public or invite-only takes nobody
 * out); `unsee`, everyone else who saw it and no longer does. Administrators and owners see every channel.
 */
export function channelLeavers<P extends Pick<Member, "userId" | "role" | "roleIds">>(
  channel: { visibility: string; audienceRoleIds?: readonly string[]; createdByUserId?: string | null },
  next: { visibility: string; audienceRoleIds: readonly string[] },
  memberIds: readonly string[],
  members: readonly P[],
  roles: readonly Role[],
) {
  const before = channel.audienceRoleIds ?? [];
  const dropped = before.filter((id) => !next.audienceRoleIds.includes(id));
  const holds = (member: P, ids: readonly string[]) => ids.some((id) => (member.roleIds ?? []).includes(id));
  const admin = (member: P) => member.role === "owner" || roles.some((role) => isAdmin(role) && (member.roleIds ?? []).includes(role.id));
  const sees = (member: P, candidate: { visibility: string; audienceRoleIds: readonly string[] }) =>
    candidate.visibility === "public" || admin(member) || (candidate.visibility === "private" && holds(member, candidate.audienceRoleIds));
  const joined = new Set(memberIds);
  const limited = next.visibility === "private" && next.audienceRoleIds.length > 0;
  return {
    leave: limited
      ? members.filter(
          (member) =>
            joined.has(member.userId) &&
            member.userId !== channel.createdByUserId &&
            holds(member, dropped) &&
            !holds(member, next.audienceRoleIds),
        )
      : [],
    unsee: members.filter(
      (member) =>
        !joined.has(member.userId) &&
        sees(member, { visibility: channel.visibility, audienceRoleIds: before }) &&
        !sees(member, next),
    ),
  };
}

/** What a new role starts from: a template's id, or `copy:<roleId>` for one of `copies`. */
export const ROLE_TEMPLATES: readonly {
  id: "blank" | "mod" | "agents" | "costs";
  keys: RolePermission[];
  icon: string;
  color: string;
}[] = [
  { id: "blank", keys: [], icon: "bolt", color: "graphite" },
  { id: "mod", keys: ["create_channels", "manage_channels", "manage_members"], icon: "flag", color: "teal" },
  {
    id: "agents",
    keys: ["create_agents", "manage_agents", "approve_actions", "manage_routines", "review_memory"],
    icon: "code",
    color: "indigo",
  },
  { id: "costs", keys: ["view_usage", "view_audit"], icon: "chart", color: "amber" },
];

/** What a new role starts from: a template's id, or `copy:<roleId>` for one of `copies`. */
export function newRoleInput(name: string, from: string, copies: readonly Role[]) {
  const copy = from.startsWith("copy:") ? copies.find((role) => `copy:${role.id}` === from) : undefined;
  const template = ROLE_TEMPLATES.find((entry) => entry.id === from);
  return {
    name,
    icon: copy?.icon ?? template?.icon,
    color: copy?.color ?? template?.color,
    permissions: copy ? copy.permissions : [...(template?.keys ?? [])],
  };
}

/** A workspace's roles at most. */
export const ROLES_MAX = 100;
/** Past this many roles the list gets a search, and past as many members a picker does. */
export const ROLES_SEARCH_FROM = 8;
export const MEMBERS_SEARCH_FROM = 8;

/** The colours a role's mark may be drawn in. */
export const ROLE_COLORS: readonly string[] = [
  "graphite",
  "teal",
  "indigo",
  "amber",
  "rose",
  "violet",
  "emerald",
  "sky",
];
