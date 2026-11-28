// Who may join a channel and how it is seen: anyone in the workspace (public), only who is added (private), or
// the people of some roles. Ported from agentes-chat's channel-access (their ADR 0125), on Whilo's group shape,
// where a private room already carries an `audienceFloor` and its allowed people.

export type ChannelAccessMode = "public" | "private" | "roles";

export interface ChannelAccess {
  mode: ChannelAccessMode;
  roleIds: string[];
}

/** The channel fields access is read from: its chosen mode, and the roles it is limited to. Whilo's rooms carry
 * `accessMode` (not the bot-visibility `visibility`, which is a different axis: who may see a member bot). */
export interface VisibleChannel {
  accessMode?: string;
  audienceRoleIds?: readonly string[];
  seenAsAdmin?: boolean;
}

const limited = (channel: VisibleChannel) => channel.accessMode === "roles" && (channel.audienceRoleIds?.length ?? 0) > 0;

/** A channel's access: public, limited to roles, or private to those added. */
export const accessOf = (channel: VisibleChannel): ChannelAccess => ({
  mode: channel.accessMode === "public" ? "public" : limited(channel) ? "roles" : "private",
  roleIds: limited(channel) ? [...(channel.audienceRoleIds ?? [])] : [],
});

/** "Roles" needs at least one role picked before it means anything. */
export const accessValid = (access: ChannelAccess): boolean => access.mode !== "roles" || access.roleIds.length > 0;

/** What the server takes for it; a public channel drops its roles on its own. */
export const accessInput = (access: ChannelAccess): { accessMode: ChannelAccessMode; audienceRoleIds?: string[] } =>
  access.mode === "public"
    ? { accessMode: "public" }
    : { accessMode: access.mode, audienceRoleIds: access.mode === "roles" ? access.roleIds : [] };

/**
 * Whether someone may join a channel they see and are not in: public, limited to roles the server shows only to
 * their people, or any for an administrator.
 */
export const joinable = (channel: VisibleChannel & { isMember: boolean }): boolean =>
  !channel.isMember && (channel.accessMode === "public" || limited(channel) || channel.seenAsAdmin === true);

/** A short label key for the access mode, for the picker and the channel's row. */
export const accessLabelKey = (mode: ChannelAccessMode): "access.public" | "access.roles" | "access.private" =>
  mode === "public" ? "access.public" : mode === "roles" ? "access.roles" : "access.private";