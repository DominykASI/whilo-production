// Roles, stored like departments: one small JSON file, read on demand, written atomically at mode 0o600.
// Never writable by agents: a role decides who may reach a computer, so only the routes here change it, and only after
// the caller's own rank was checked. The order in the file is the rank order (index 0 outranks everything below it),
// and `everyone` always sits last so reordering can never put the base role above a real one.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

import { writeFileAtomic } from "./atomic.ts";
import { DATA_DIR } from "./config.ts";
import { userError, userErrorThrown, type UserErrorKey } from "./user-errors.ts";

export const TEAM_ROLES_FILE = join(DATA_DIR, "team-roles.json");
export const ROLES_MAX = 100;
export const ROLE_KEYS_MAX = 64;
const NAME_MAX = 40;

/** One stored role. Mirrors `Role` in `src/lib/roles.ts` with the computed flags dropped: `editable`, `givable` and
 * `people` depend on the viewer and the people list, so they are derived on the way out, never stored. */
export interface StoredRole {
  id: string;
  kind: "custom" | "everyone";
  name: string;
  icon: string;
  color: string;
  position: number;
  permissions: string[];
  mentionable: boolean;
  hoist: boolean;
  /** Who holds it: team member keys (an email, or `@domain`). The base role holds everyone and stores no list. */
  holders: string[];
}

interface TeamRolesFile {
  version: 1;
  roles: StoredRole[];
}

const KEY = /^[a-z][a-z0-9_]{0,63}$/;
const ID = /^[\w-]{1,64}$/;
const storedRoleSchema = z.object({
  id: z.string().regex(ID),
  kind: z.enum(["custom", "everyone"]),
  name: z.string().trim().min(1).max(NAME_MAX),
  icon: z.string().trim().min(1).max(24),
  color: z.string().trim().min(1).max(24),
  position: z.number().int().min(0).max(ROLES_MAX),
  permissions: z.array(z.string().regex(KEY)).max(ROLE_KEYS_MAX),
  mentionable: z.boolean(),
  hoist: z.boolean(),
  holders: z.array(z.string().trim().min(1).max(254)).max(2_000),
}).strict();

const teamRolesFileSchema = z.object({ version: z.literal(1), roles: z.array(z.unknown()) });

const EVEYONE_ID = "everyone";

/** The base role every member has. Kept in one place so the file and the wire never disagree about it. */
export function baseRole(): StoredRole {
  return {
    id: EVEYONE_ID,
    kind: "everyone",
    name: "Everyone",
    icon: "users",
    color: "graphite",
    position: ROLES_MAX,
    permissions: ["post", "talk_to_agents", "upload_files"],
    mentionable: true,
    hoist: false,
    holders: [],
  };
}

/** Rank order: index ascends as rank descends, and the base role is always last. */
export function orderRoles(roles: readonly StoredRole[]): StoredRole[] {
  const custom = roles.filter((role) => role.kind === "custom")
    .slice()
    .sort((left, right) => left.position - right.position);
  const base = roles.find((role) => role.kind === "everyone") ?? baseRole();
  return [...custom.map((role, index) => ({ ...role, position: index })), { ...base, position: custom.length }];
}

function loadFile(forWrite = false): TeamRolesFile {
  if (!existsSync(TEAM_ROLES_FILE)) return { version: 1, roles: [baseRole()] };
  try {
    const input: unknown = JSON.parse(readFileSync(TEAM_ROLES_FILE, "utf8"));
    const shape = teamRolesFileSchema.safeParse(input);
    if (!shape.success) throw new Error("Invalid roles file");
    const roles: StoredRole[] = [];
    for (const raw of shape.data.roles) {
      const parsed = storedRoleSchema.safeParse(raw);
      if (parsed.success) roles.push(parsed.data);
    }
    // A file without a base role still means everyone is a member, so the base is added rather than the file refused.
    if (!roles.some((role) => role.kind === "everyone")) roles.push(baseRole());
    if (roles.filter((role) => role.kind === "everyone").length > 1) {
      const first = roles.find((role) => role.kind === "everyone")!;
      return { version: 1, roles: orderRoles([...roles.filter((role) => role.kind !== "everyone"), first]) };
    }
    return { version: 1, roles: orderRoles(roles).slice(0, ROLES_MAX + 1) };
  } catch {
    if (forWrite) throw userErrorThrown("serverError.role.readFailed");
    return { version: 1, roles: [baseRole()] };
  }
}

function saveFile(data: TeamRolesFile): void {
  mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  writeFileAtomic(TEAM_ROLES_FILE, JSON.stringify({ version: 1, roles: orderRoles(data.roles) }, null, 2), { mode: 0o600 });
}

export function readRoles(): StoredRole[] {
  return loadFile().roles;
}

export function writeRoles(roles: readonly StoredRole[]): StoredRole[] {
  const parsed = roles.map((role) => storedRoleSchema.parse(role));
  if (parsed.filter((role) => role.kind === "custom").length > ROLES_MAX) {
    throw userErrorThrown("serverError.role.tooMany", { count: String(ROLES_MAX) });
  }
  if (parsed.filter((role) => role.kind === "everyone").length !== 1) throw new Error("Roles must hold exactly one base role");
  const next = orderRoles(parsed);
  saveFile({ version: 1, roles: next });
  return next;
}

/** The custom roles a member holds: their stored `holders` lists name them, and the base role is implied. */
export function rolesOfMember(roles: readonly StoredRole[], memberKey: string): StoredRole[] {
  const key = memberKey.trim().toLowerCase();
  if (!key) return [];
  return roles.filter((role) => role.kind === "everyone" || role.holders.some((holder) => holder.toLowerCase() === key));
}

/** Every permission a member ends with, the base role's included, with `administrator` implying the rest. */
export function permissionsOf(roles: readonly StoredRole[], memberKey: string): string[] {
  const keys = new Set<string>();
  for (const role of rolesOfMember(roles, memberKey)) for (const key of role.permissions) keys.add(key);
  if (keys.has("administrator")) return ["administrator"];
  return [...keys];
}

export function roleError(code: UserErrorKey) {
  return userError(code);
}