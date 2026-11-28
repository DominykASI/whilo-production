// The wire shape of a per-channel permission exception. Both the client (which resolves them in
// `src/lib/channel-permissions.ts`) and the server (which stores and bounds them) share this, so a channel's
// exceptions cannot drift between what the UI edits and what the API persists.

/** The keys a channel exception can decide. The workspace's other keys are not per-channel. */
export const CHANNEL_KEYS = ["read", "post", "talk_to_agents", "manage_channels"] as const;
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

/** Whether a value is a well-formed exception — the bound the server enforces on a PATCH. */
export function isChannelOverride(value: unknown): value is ChannelOverride {
  if (!value || typeof value !== "object") return false;
  const o = value as Record<string, unknown>;
  const target = o.target;
  if (target !== "everyone" && target !== "role" && target !== "person") return false;
  if (target !== "everyone" && typeof o.id !== "string") return false;
  if (o.id !== undefined && typeof o.id !== "string") return false;
  const keys = (list: unknown) => Array.isArray(list) && list.every(isChannelKey);
  return keys(o.allow) && keys(o.deny);
}