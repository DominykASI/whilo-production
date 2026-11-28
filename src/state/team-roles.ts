// The workspace's roles, for the Roles surface. The math is `lib/roles`; this only carries the stored list to and from
// the server, which is the gate. Off a Team Cloud (no signed-in people to rank) the store stays empty and the surface
// hides itself, so a personal Whilo never shows a roles screen that manages nobody.
import { useSyncExternalStore } from "react";

import { api } from "./api";
import { presenceOf, useChannelPresence } from "./channel-presence";
import { currentTeamPeople, useTeamPeople } from "./team-people";
import type { ChannelMember } from "@/lib/member-groups";
import type { Member, Role } from "@/lib/roles";

/** The stored role as the server sends it: the same shape `Role` has, minus the flags the viewer decides. */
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
  holders: string[];
}

let snapshot: StoredRole[] | null = null;
let needsRefresh = false;
const listeners = new Set<() => void>();

function publish(next: StoredRole[] | null): void {
  snapshot = next;
  for (const listener of listeners) listener();
}

export function currentRoles(): StoredRole[] | null {
  return snapshot;
}

export function useStoredRoles(): StoredRole[] | null {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, () => snapshot, () => snapshot);
}

/** Load the list once per session; a failed load leaves it null so the surface hides rather than lie. */
export async function loadRoles(): Promise<void> {
  if (snapshot || needsRefresh) return;
  needsRefresh = true;
  try {
    const answer = await api<{ roles?: StoredRole[] }>("/api/team/roles", { background: true });
    publish(Array.isArray(answer?.roles) ? answer.roles : []);
  } catch {
    publish(null);
  } finally {
    needsRefresh = false;
  }
}

export async function saveRoles(roles: readonly StoredRole[]): Promise<StoredRole[] | null> {
  const answer = await api<{ roles?: StoredRole[] }>("/api/team/roles", {
    method: "PUT",
    body: JSON.stringify({ roles }),
    background: true,
  });
  if (Array.isArray(answer?.roles)) publish(answer.roles);
  return Array.isArray(answer?.roles) ? answer.roles : null;
}

/** A stored role as the surface draws it. `people` is counted from the team, and `editable`/`givable` follow the viewer's
 * own rank: an admin may change anything, anyone else only roles at or below the best they hold. */
export function drawRole(role: StoredRole, peopleCount: number, isAdmin: boolean, myRank: number): Role {
  const below = isAdmin || role.kind === "everyone" || role.position >= myRank;
  return {
    id: role.id,
    kind: role.kind,
    name: role.name,
    icon: role.icon,
    color: role.color,
    position: role.position,
    permissions: [...role.permissions],
    mentionable: role.mentionable,
    hoist: role.hoist,
    people: peopleCount,
    editable: below,
    givable: below,
  };
}

/** Every teammate as the surface needs them, with the roles they hold resolved from `holders`. */
export function membersFromTeam(roles: readonly StoredRole[]): Member[] {
  const team = currentTeamPeople();
  if (!team) return [];
  return team.people.map((person) => {
    const key = person.email.toLowerCase();
    const roleIds = roles.filter((role) => role.kind === "everyone" || role.holders.some((holder) => holder.toLowerCase() === key)).map((role) => role.id);
    return {
      userId: person.email,
      name: person.name,
      role: person.role === "owner" || person.role === "admin" ? person.role : person.role === "outside" ? "outside" : "member",
      roleIds,
      pictureUrl: person.pictureUrl,
    };
  });
}

/**
 * The members column's roles and people: the hoisted roles the column groups by, and every teammate with their
 * roles resolved. Null off a Team Cloud, where the column has only agents to show.
 */
export function useMembersColumn(groupId?: string | null): { roles: Role[]; people: Extract<ChannelMember, { kind: "person" }>[] } | null {
  const stored = useStoredRoles();
  const team = useTeamPeople();
  const present = useChannelPresence(groupId ?? null);
  if (!stored || !team) return null;
  const me = (team.me?.email ?? "").toLowerCase();
  const mine = stored.filter((role) => role.kind === "everyone" || role.holders.some((holder) => holder.toLowerCase() === me)).map((role) => role.id);
  const myRank = stored.reduce((best, role) => (mine.includes(role.id) ? Math.min(best, role.position) : best), Number.POSITIVE_INFINITY);
  return {
    roles: stored.map((role) => drawRole(role, team.people.length, team.admin, myRank)),
    people: team.people.map((person) => ({
      kind: "person" as const,
      userId: person.email,
      name: person.name,
      role: person.role === "owner" || person.role === "admin" ? person.role : person.role === "outside" ? "outside" : "member",
      roleIds: stored
        .filter((role) => role.kind === "everyone" || role.holders.some((holder) => holder.toLowerCase() === person.email.toLowerCase()))
        .map((role) => role.id),
      presence: presenceOf(present, person.email.trim().toLowerCase(), person.role === "outside"),
    })),
  };
}

/** A hook the Roles surface calls: the drawn roles, the members and the save path, or null where roles do not apply. */
export function useRolesSurface(): { roles: Role[]; members: Member[]; canManage: boolean; save: (roles: Role[]) => Promise<void> } | null {
  const stored = useStoredRoles();
  const team = useTeamPeople();
  if (!stored || !team) return null;
  const peopleCount = team.people.length;
  const me = (team.me?.email ?? "").toLowerCase();
  const mine = stored.filter((role) => role.kind === "everyone" || role.holders.some((holder) => holder.toLowerCase() === me)).map((role) => role.id);
  const myRank = stored.reduce((best, role) => (mine.includes(role.id) ? Math.min(best, role.position) : best), Number.POSITIVE_INFINITY);
  const roles = stored.map((role) => drawRole(role, peopleCount, team.admin, myRank));
  const members = membersFromTeam(stored);
  return {
    roles,
    members,
    canManage: team.admin || mine.length > 0,
    save: async (next) => {
      const payload: StoredRole[] = next.map((role) => ({
        id: role.id,
        kind: role.kind,
        name: role.name,
        icon: role.icon,
        color: role.color,
        position: role.position,
        permissions: role.permissions,
        mentionable: role.mentionable,
        hoist: role.hoist,
        holders: stored.find((candidate) => candidate.id === role.id)?.holders ?? [],
      }));
      await saveRoles(payload);
    },
  };
}