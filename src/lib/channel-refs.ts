// `#channel` references in a message: where each one sits in the text and which channel it names. A message keeps
// the channel each name meant when it was written (`meta.channelRefs`, lower-case name → id), so a renamed channel
// still links; a name the message did not store resolves by the channel's current name, ignoring case. Only a
// channel the reader can see becomes a link. Ported from agentes-chat's channel-refs.

/** A `#name` reference: a `#` at a word start and the name after it. */
export const CHANNEL_REF = /(^|[\s(])#([\p{L}\p{N}][\p{L}\p{N}_-]*)/gu;

/** A piece of text: plain words, or a `#name` reference (`name` lower-case, as channels are named). */
export type ChannelRefPart = { text: string; name?: undefined } | { text: string; name: string };

/** A text split around its `#name` references ("see #Eng." → "see ", "#Eng" (eng), "."). */
export function splitChannelRefs(text: string): ChannelRefPart[] {
  const out: ChannelRefPart[] = [];
  let last = 0;
  for (const match of text.matchAll(CHANNEL_REF)) {
    const lead = match[1] ?? "";
    const name = match[2] ?? "";
    const start = (match.index ?? 0) + lead.length;
    if (start > last) out.push({ text: text.slice(last, start) });
    out.push({ text: `#${name}`, name: name.toLowerCase() });
    last = start + 1 + name.length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

const NO_REFS: Record<string, string> = Object.freeze({}) as Record<string, string>;

/**
 * A message's `meta.channelRefs`: the channel each lower-case name meant when it was written. The same frozen
 * object when absent, so a memoized message does not re-render on a fresh empty map every time.
 */
export function channelRefsOf(meta: Record<string, unknown> | null | undefined): Record<string, string> {
  const refs = meta?.channelRefs;
  if (!refs || typeof refs !== "object" || Array.isArray(refs)) return NO_REFS;
  return Object.values(refs).every((id) => typeof id === "string") ? (refs as Record<string, string>) : NO_REFS;
}

/**
 * Which channel `#name` names: the one the message stored, else the channel named so now (ignoring case).
 * `known` is the channel when the reader's list has it; only `id` when the message names one the list does not
 * (archived, or private and not theirs). Null: plain text.
 */
export function resolveChannelRef<C extends { id: string; name: string }>(
  name: string,
  refs: Record<string, string> | undefined,
  channels: readonly C[],
): { id: string; known: C | null } | null {
  const key = name.toLowerCase();
  const id = refs?.[key];
  if (id) return { id, known: channels.find((channel) => channel.id === id) ?? null };
  const known = channels.find((channel) => channel.name.toLowerCase() === key);
  return known ? { id: known.id, known } : null;
}

/** What of a name a message's refs recorded, for a card that asks the server about an unknown channel. */
export function referencedId(name: string, refs: Record<string, string> | undefined): string | undefined {
  return refs?.[name.toLowerCase()];
}