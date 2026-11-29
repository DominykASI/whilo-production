// The sidebar's red mention badge for a room, Discord-style: how many of the conversation's unread messages tag
// the person reading it. Detection is the renderer's own (`@you`/the profile name, `@everyone` outside a DM), over
// the same prose mask code spans get, so a tag inside a code block never counts. Newer servers send the exact count
// on the room (`mentionCount`, over the whole transcript); older ones omit it and the badge counts the messages
// already loaded, from the same cursor the New divider uses.
import { personTagNames, proseMentionsReader } from "../../shared/person-mention";
import type { WireMessage } from "../../shared/wire";
import { firstUnreadMessageId } from "./unread-divider";

type MentionLine = Pick<WireMessage, "id" | "role" | "text" | "peerAsk">;

/**
 * Unread messages that tag the reader: their `@you`/profile-name tag, or `@everyone` when `everyone` is set
 * (rooms only — a DM's bots answer to no broadcast). `lastReadMessageId` is the room's read cursor, the same one the
 * New divider anchors on; with none, the cursor falls back to the last message the person wrote, as the divider does.
 * `serverCount` is the wire's `mentionCount`: when the server sends it, it wins — it counted the whole transcript,
 * not just the loaded page.
 */
export function roomMentionCount(options: {
  messages: readonly MentionLine[];
  lastReadMessageId?: string;
  profileName?: string | null;
  /** Room member bot names, so a bot's longer name wins over a same-named person tag. */
  botNames?: readonly string[];
  everyone?: boolean;
  serverCount?: number;
}): number {
  if (typeof options.serverCount === "number") return Math.max(0, options.serverCount);
  const first = firstUnreadMessageId(options.messages, options.lastReadMessageId);
  if (!first) return 0;
  const start = options.messages.findIndex((message) => message.id === first);
  if (start < 0) return 0;
  const personNames = personTagNames(options.profileName);
  const botNames = options.botNames ?? [];
  const everyone = options.everyone !== false;
  let count = 0;
  for (const message of options.messages.slice(start)) {
    if (message.text && proseMentionsReader(message.text, personNames, botNames, everyone)) count += 1;
  }
  return count;
}
