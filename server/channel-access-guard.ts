// The server side of a channel's permission exceptions: what a send must pass before the transcript takes it.
//
// The client hides a composer a person cannot use, but a hidden composer is a courtesy, not a refusal — a
// stale tab, a replayed request or a direct API call never sees the hidden UI. So the same math runs here, on
// the same stored exceptions, and a `deny` on the key a route needs becomes a 403.

import { channelMay, overridesFor } from "../shared/channel-permissions.ts";
import type { ChannelKey, ChannelOverride } from "../shared/channel-override.ts";
import type { MemberAuthority } from "./channel-authority.ts";
import type { GroupRecord } from "./store.ts";
import { readRoles } from "./team-roles.ts";

export type { MemberAuthority };

/** Workspace permissions for a member: everyone posts and talks to agents; running the workspace adds admin keys. */
export function workspacePermissions(authority: MemberAuthority): ReadonlySet<string> {
  const keys = new Set<string>(["read", "post", "talk_to_agents"]);
  if (authority.ownerOrAdmin) {
    keys.add("administrator");
    keys.add("manage_channels");
  }
  return keys;
}

/**
 * The roles the member holds in this channel's workspace, in file order. The base `everyone` role always
 * applies, so its exception reaches every member even when no role names them.
 */
export function memberRoleIds(memberKey: string | null): string[] {
  const ids = ["everyone"];
  if (!memberKey) return ids;
  for (const role of readRoles()) {
    if (role.kind === "everyone") continue;
    if (role.holders.includes(memberKey)) ids.push(role.id);
  }
  return ids;
}

/** Every exception that applies to this member in this channel — everyone's, their roles', their own. */
export function channelExceptionsFor(group: GroupRecord, memberKey: string | null): ChannelOverride[] {
  const overrides = group.channelOverrides;
  if (!overrides?.length) return [];
  return overridesFor(overrides, memberKey ?? "", memberRoleIds(memberKey));
}

/** Whether this caller may use a channel key here, after the channel's exceptions narrow their workspace rights. */
export function channelAllows(
  group: GroupRecord,
  authority: MemberAuthority,
  key: ChannelKey,
): boolean {
  const exceptions = channelExceptionsFor(group, authority.memberKey);
  if (exceptions.length === 0) return true;
  return channelMay(workspacePermissions(authority), exceptions, key);
}

/** The refusal a route returns when a channel exception denies the key, or `null` to let the request through. */
export function channelRefusal(
  group: GroupRecord,
  authority: MemberAuthority,
  key: ChannelKey,
): { status: 403; error: string } | null {
  if (channelAllows(group, authority, key)) return null;
  return {
    status: 403,
    error: key === "read"
      ? "this channel's permissions do not let you read it"
      : key === "post"
      ? "this channel's permissions do not let you post here"
      : key === "talk_to_agents"
        ? "this channel's permissions do not let you reach the agents here"
        : "this channel's permissions do not let you manage it",
  };
}

/**
 * The keys a caller holds in this channel, so a client can hide the composer instead of failing on send. Absent
 * from the wire when the channel has no exceptions at all: an unconﬁgured channel costs no extra field.
 */
export function callerVerdict(
  group: GroupRecord,
  authority: MemberAuthority,
): Record<ChannelKey, boolean> | undefined {
  if (!group.channelOverrides?.length) return undefined;
  const workspace = workspacePermissions(authority);
  const exceptions = channelExceptionsFor(group, authority.memberKey);
  return {
    read: channelMay(workspace, exceptions, "read"),
    post: channelMay(workspace, exceptions, "post"),
    talk_to_agents: channelMay(workspace, exceptions, "talk_to_agents"),
    manage_channels: channelMay(workspace, exceptions, "manage_channels"),
  };
}