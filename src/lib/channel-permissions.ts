// Per-channel permission exceptions (agentes-chat's ADR 0134): a channel can allow or deny a key for `everyone`,
// for a role, or for one person, layered over the workspace's own permissions. The resolution order is Discord's —
// a person's own exception first, then their roles' (any allow beats a deny), then `everyone`'s — and an
// administrator is never overridden.

import type { Role } from "@/lib/roles";

/** The keys a channel exception can decide. The workspace's other keys are not per-channel. */
export const CHANNEL_KEYS = ["post", "talk_to_agents", "manage_channels"] as const;
export type ChannelKey = (typeof CHANNEL_KEYS)[number];

export const isChannelKey = (value: unknown): value is ChannelKey =>
  typeof value === "string" && (CHANNEL_KEYS as readonly string[]).includes(value);

/** Who an exception is for: the base (`everyone`), a role, or one person. */
export type OverrideTarget = "everyone" | "role" | "person";

/** One exception that applies to a person in a channel. */
export interface ChannelOverride {
  target: OverrideTarget;
  /** The role id when `target` is `"role"`; the person's id when `"person"`; unset for `everyone`. */
  id?: string;
  allow: ChannelKey[];
  deny: ChannelKey[];
}

/** The most exceptions one channel holds. */
export const CHANNEL_OVERRIDES_MAX = 100;

/** An exception's say on a key: `true` (allow), `false` (deny), or `undefined` (no opinion, inherit). */
const decided = (override: ChannelOverride | undefined, key: ChannelKey): boolean | undefined =>
  override?.allow.includes(key) ? true : override?.deny.includes(key) ? false : undefined;

/**
 * A person's permissions in one channel: their workspace permissions, then `everyone`'s exception, then their
 * roles' (any allow wins over a deny), then their own, last. An administrator is never overridden, and
 * `manage_channels` held in the workspace is never taken away by a channel exception.
 *
 * `overrides` must contain only the exceptions that apply to this person — their own, their roles', and
 * `everyone`'s — which `overridesFor` composes.
 */
export function channelPermissions(
  permissions: ReadonlySet<string>,
  overrides: readonly ChannelOverride[],
): ReadonlySet<string> {
  if (overrides.length === 0 || permissions.has("administrator")) return permissions;
  const out = new Set(permissions);
  const everyone = overrides.find((o) => o.target === "everyone");
  const person = overrides.find((o) => o.target === "person");
  const roles = overrides.filter((o) => o.target === "role");
  for (const key of CHANNEL_KEYS) {
    if (key === "manage_channels" && permissions.has(key)) continue;
    const byRoles = roles.some((o) => o.allow.includes(key))
      ? true
      : roles.some((o) => o.deny.includes(key))
        ? false
        : undefined;
    const verdict = decided(person, key) ?? byRoles ?? decided(everyone, key);
    if (verdict === true) out.add(key);
    else if (verdict === false) out.delete(key);
  }
  return out;
}

/** Whether a person may a key in a channel: workspace permissions, then the channel's exceptions. */
export function channelMay(
  permissions: ReadonlySet<string>,
  overrides: readonly ChannelOverride[],
  key: ChannelKey,
): boolean {
  return channelPermissions(permissions, overrides).has(key);
}

/**
 * The exceptions that apply to one person: `everyone`'s, each of their roles', and their own — the set
 * `channelPermissions` resolves against.
 */
export function overridesFor(
  all: readonly ChannelOverride[],
  personId: string,
  roleIds: readonly string[] = [],
): ChannelOverride[] {
  return all.filter(
    (override) =>
      override.target === "everyone" ||
      (override.target === "person" && override.id === personId) ||
      (override.target === "role" && override.id !== undefined && roleIds.includes(override.id)),
  );
}

/** An empty exception list keyed by target id, ready to edit. */
export function newOverride(target: OverrideTarget, id?: string): ChannelOverride {
  return { target, id, allow: [], deny: [] };
}

/** A public list of roles as exception targets, everyone first, for a picker. */
export function overrideTargets(roles: readonly Role[], people: readonly { userId: string; name: string }[] = []) {
  return {
    roles: roles.filter((role) => role.kind === "everyone" || role.id).map((role) => ({ id: role.id, name: role.name })),
    people: people.map((person) => ({ id: person.userId, name: person.name })),
  };
}