// Roles over the wire. Reading is open to any signed-in member (they need to know what their roles let them reach);
// writing needs `manage_roles`, and a member may never change a role that outranks their own. The rank check lives here
// because the browser is not the gate. Every handler answers with the whole role list so two open panels cannot drift.
import { z } from "zod";

import type { RequestAuth } from "../request-auth.ts";
import { readRoles, roleError, ROLES_MAX, writeRoles, type StoredRole } from "../team-roles.ts";
import { PASS, type RouteHandler } from "./table.ts";

const KEY = /^[a-z][a-z0-9_]{0,63}$/;
const ID = /^[\w-]{1,64}$/;

const saveBody = z.object({
  roles: z.array(z.object({
    id: z.string().regex(ID),
    kind: z.enum(["custom", "everyone"]),
    name: z.string().trim().min(1).max(40),
    icon: z.string().trim().min(1).max(24),
    color: z.string().trim().min(1).max(24),
    position: z.number().int().min(0).max(ROLES_MAX),
    permissions: z.array(z.string().regex(KEY)).max(64),
    mentionable: z.boolean(),
    hoist: z.boolean(),
    holders: z.array(z.string().trim().min(1).max(254)).max(2_000),
  }).strict()).max(ROLES_MAX + 1),
}).strict();

export interface TeamRoleRouteDeps {
  /** The signed-in member's key, or null for a loopback service with no person behind it. */
  memberKey(auth: RequestAuth): string | null;
  /** Whether the session may change roles at all. */
  canManage(auth: RequestAuth): boolean;
}

/** The best rank a member holds: the smallest position among their roles. Lower is higher ranked. */
function rankOf(roles: readonly StoredRole[], memberKey: string | null): number {
  if (!memberKey) return Number.POSITIVE_INFINITY;
  const key = memberKey.toLowerCase();
  const held = roles.filter((role) => role.kind === "everyone" || role.holders.some((holder) => holder.toLowerCase() === key));
  return held.reduce((best, role) => Math.min(best, role.position), Number.POSITIVE_INFINITY);
}

export function createTeamRoleRoutes(deps: TeamRoleRouteDeps): RouteHandler {
  const { memberKey, canManage } = deps;
  return async ({ req, res, path, method, auth, json, readBody }) => {
    if (path !== "/api/team/roles") return PASS;

    if (method === "GET") {
      const key = memberKey(auth)?.toLowerCase() ?? null;
      const roles = readRoles();
      return json(res, 200, {
        roles,
        mine: key ? roles.filter((role) => role.kind === "everyone" || role.holders.some((holder) => holder.toLowerCase() === key)).map((role) => role.id) : [],
      });
    }

    if (method === "PUT") {
      if (!canManage(auth)) return json(res, 403, roleError("serverError.role.noPermission"));
      const parsed = saveBody.safeParse(await readBody(req));
      if (!parsed.success) return json(res, 400, roleError("serverError.role.unknownKey"));

      const before = readRoles();
      const next = parsed.data.roles;
      const key = memberKey(auth);
      const myRank = rankOf(before, key);

      // A role above the caller's own rank is untouchable, and the base role is never removed or re-keyed.
      const baseBefore = before.find((role) => role.kind === "everyone")!;
      const baseAfter = next.find((role) => role.kind === "everyone");
      if (!baseAfter || baseAfter.id !== baseBefore.id) return json(res, 400, roleError("serverError.role.base"));
      for (const role of before) {
        if (role.kind === "everyone" || role.position >= myRank) continue;
        const after = next.find((candidate) => candidate.id === role.id);
        if (!after || JSON.stringify(after) !== JSON.stringify(role)) return json(res, 403, roleError("serverError.role.above"));
      }

      const names = next.filter((role) => role.kind === "custom").map((role) => role.name.trim().toLowerCase());
      if (new Set(names).size !== names.length) return json(res, 409, roleError("serverError.role.duplicate"));

      try {
        return json(res, 200, { roles: writeRoles(next) });
      } catch (error) {
        const refusal = error as { errorKey?: string };
        if (refusal?.errorKey) return json(res, 400, { error: (error as Error).message, errorKey: refusal.errorKey });
        throw error;
      }
    }

    return PASS;
  };
}