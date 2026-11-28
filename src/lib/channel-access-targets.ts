// The targets a channel's permission exceptions can name — `everyone`, a role, or one person — and what each
// resolves to. The wire (`shared/channel-override.ts`) and the server guard (`server/channel-access-guard.ts`)
// already speak all three; this module is the client's mirror of that resolution so the settings page can show
// a target's effective answer before it is saved, with the same math the send path enforces.
//
// A person is named by their team key (the session email, lowercased — `server/channel-authority.ts`), so every
// comparison here folds case the way the guard's `memberKey` does.

import { grants, isEveryone, type Role } from "@/lib/roles";
import {
  CHANNEL_KEYS,
  channelPermissions,
  type ChannelKey,
  type ChannelOverride,
  type OverrideTarget,
} from "@/lib/channel-permissions";

/** The id an exception stores for a person: their team key, folded the way the server's `memberKey` is. */
export const personKey = (id: string): string => id.trim().toLowerCase();

/** Who an exception row is for. `id` is the role id or the person's team key; unset for `everyone`. */
export interface OverrideTargetRef {
  target: OverrideTarget;
  id?: string;
}

const sameId = (a: string | undefined, b: string | undefined) =>
  a !== undefined && b !== undefined && a.trim().toLowerCase() === b.trim().toLowerCase();

/** The stored exception for one target, if the channel has one. */
export function overrideFor(
  overrides: readonly ChannelOverride[],
  ref: OverrideTargetRef,
): ChannelOverride | undefined {
  return overrides.find((o) => {
    if (o.target !== ref.target) return false;
    if (ref.target === "everyone") return true;
    return sameId(o.id, ref.id);
  });
}

/** Whether an exception still decides anything: an allow or a deny on some key. */
export const overrideHasKeys = (override: ChannelOverride | undefined): boolean =>
  Boolean(override && (override.allow.length > 0 || override.deny.length > 0));

/**
 * The exception list with `key` set to `verdict` for one target. `inherit` removes the key's say; an exception
 * left with no keys is dropped, so "back to the team's answer" never stores an empty row.
 */
export function withKeyVerdict(
  overrides: readonly ChannelOverride[],
  ref: OverrideTargetRef,
  key: ChannelKey,
  verdict: "allow" | "deny" | "inherit",
): ChannelOverride[] {
  const mine = overrideFor(overrides, ref);
  const rest = overrides.filter((o) => o !== mine);
  const allow = (mine?.allow ?? []).filter((k) => k !== key);
  const deny = (mine?.deny ?? []).filter((k) => k !== key);
  if (verdict === "allow") allow.push(key);
  if (verdict === "deny") deny.push(key);
  if (!allow.length && !deny.length) return rest;
  const next: ChannelOverride = mine
    ? { ...mine, allow, deny }
    : { target: ref.target, id: ref.target === "everyone" ? undefined : ref.id, allow, deny };
  return [...rest, next];
}

/** The exception list without one target's exception at all. */
export const withoutOverride = (
  overrides: readonly ChannelOverride[],
  ref: OverrideTargetRef,
): ChannelOverride[] => overrides.filter((o) => o !== overrideFor(overrides, ref));

/** The workspace permissions the channel's exceptions layer over: `everyone`'s grants plus `read`. */
export function baseChannelPermissions(roles: readonly Role[]): ReadonlySet<string> {
  const keys = grants(roles.find(isEveryone)?.permissions ?? []);
  keys.add("read");
  return keys;
}

/**
 * Every exception that applies to a member holding `roleIds`, resolved the way `overridesFor` does but with the
 * person comparison folded the way the server's `memberKey` is (team keys are emails, matched case-insensitively
 * here and lowercased at write time).
 */
function applicableOverrides(
  overrides: readonly ChannelOverride[],
  personId: string | undefined,
  roleIds: readonly string[],
): ChannelOverride[] {
  const key = personId === undefined ? undefined : personKey(personId);
  return overrides.filter(
    (o) =>
      o.target === "everyone" ||
      (o.target === "role" && o.id !== undefined && roleIds.includes(o.id)) ||
      (o.target === "person" && key !== undefined && sameId(o.id, key)),
  );
}

/**
 * What one target's members end up allowed in this channel: the target's workspace permissions (its own role's
 * grants over `everyone`'s for a role, the person's held roles for a person) with the exceptions that reach them
 * resolved on top — the same `channelPermissions` the send guard runs.
 */
export function targetResolution(
  roles: readonly Role[],
  overrides: readonly ChannelOverride[],
  ref: OverrideTargetRef,
  personRoleIds: readonly string[] = [],
): Record<ChannelKey, boolean> {
  const base = baseChannelPermissions(roles);
  let permissions: ReadonlySet<string> = base;
  let roleIds: readonly string[] = [];
  let personId: string | undefined;
  if (ref.target === "role" && ref.id !== undefined) {
    const role = roles.find((r) => r.id === ref.id);
    permissions = new Set([...base, ...grants(role?.permissions ?? [])]);
    roleIds = [ref.id];
  } else if (ref.target === "person" && ref.id !== undefined) {
    const held = new Set(personRoleIds);
    const extra = roles
      .filter((r) => !isEveryone(r) && held.has(r.id))
      .flatMap((r) => [...grants(r.permissions)]);
    permissions = new Set([...base, ...extra]);
    roleIds = [...held];
    personId = ref.id;
  }
  const resolved = channelPermissions(permissions, applicableOverrides(overrides, personId, roleIds));
  return Object.fromEntries(CHANNEL_KEYS.map((key) => [key, resolved.has(key)])) as Record<ChannelKey, boolean>;
}
