// Per-channel permission exceptions (agentes-chat's ADR 0134): a channel can allow or deny a key for `everyone`,
// for a role, or for one person, layered over the workspace's own permissions. The resolution order is Discord's —
// a person's own exception first, then their roles' (any allow beats a deny), then `everyone`'s — and an
// administrator is never overridden.
//
// The math itself lives in `shared/channel-permissions.ts` so the server resolves a send against exactly the
// rules this UI edits. This module keeps the client-shaped helpers that only a picker needs.

import type { Role } from "@/lib/roles";
import {
  CHANNEL_KEYS,
  CHANNEL_OVERRIDES_MAX,
  isChannelKey,
  type ChannelKey,
  type ChannelOverride,
  type OverrideTarget,
} from "../../shared/channel-override";
import { channelMay, channelPermissions, overridesFor } from "../../shared/channel-permissions";

export { CHANNEL_KEYS, CHANNEL_OVERRIDES_MAX, isChannelKey, channelMay, channelPermissions, overridesFor };
export type { ChannelKey, ChannelOverride, OverrideTarget };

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
