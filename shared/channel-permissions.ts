// The permission math for a channel's exceptions, in `shared/` because both sides need the same answer: the
// client resolves it to hide what a person cannot do, and the server resolves it to refuse a send a hidden
// composer never should have offered. One implementation, so the button and the refusal cannot disagree.
//
// The order is Discord's — a person's own exception first, then their roles' (any allow beats a deny), then
// `everyone`'s — and an administrator is never overridden.

import { CHANNEL_KEYS, type ChannelKey, type ChannelOverride } from "./channel-override.ts";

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