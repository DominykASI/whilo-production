// The server side of the sidebar's mention badge: the exact count of a room's unread messages that tag the
// person reading it, over the whole transcript rather than the page a client happens to hold. It reads the same
// read cursor the New divider uses (`lastReadMessageId`, per person on a Team Cloud) and the same prose mask and
// tag rules as the renderer (shared/person-mention.ts), so the badge can never disagree with what is on screen.
//
// There is no stored counter to drift: the count is derived from the cursor at projection time, so reading the
// room resets it by construction and a message appended at any hour is counted the moment it lands.

import type { WireMessage } from "../shared/wire.ts";
import { personTagNames, proseMentionsReader } from "../shared/person-mention.ts";
import { peerLine } from "../src/lib/peer-message.ts";

export type RoomMentionLine = Pick<WireMessage, "id" | "role" | "text" | "peerAsk">;

const fromPerson = (message: RoomMentionLine) => message.role === "user" && !peerLine(message);

/** Where the unread window opens: after the read cursor, or — with none — after the last line a person wrote,
 * the same anchor `firstUnreadMessageId` gives the client. */
function unreadStart(messages: readonly RoomMentionLine[], lastReadMessageId: string | undefined): number {
  let seen = -1;
  for (let i = messages.length - 1; i >= 0 && seen < 0; i--) if (fromPerson(messages[i]!)) seen = i;
  if (lastReadMessageId) {
    const at = messages.findIndex((message) => message.id === lastReadMessageId);
    seen = Math.max(seen, at);
  }
  return seen + 1;
}

/**
 * How many messages after the reader's cursor tag them: their `@you`/profile-name tag, or `@everyone` when
 * `everyone` is set (rooms only — a DM's bots answer to no broadcast). `profileName` is the reader's display
 * name; `botNames` are the room's member bots, whose longer names win over a same-named person tag.
 */
export function roomMentionCount(options: {
  messages: readonly RoomMentionLine[];
  lastReadMessageId?: string;
  profileName?: string | null;
  botNames?: readonly string[];
  everyone?: boolean;
}): number {
  const start = unreadStart(options.messages, options.lastReadMessageId);
  if (start >= options.messages.length) return 0;
  const personNames = personTagNames(options.profileName);
  const botNames = options.botNames ?? [];
  const everyone = options.everyone !== false;
  let count = 0;
  for (const message of options.messages.slice(start)) {
    if (message.text && proseMentionsReader(message.text, personNames, botNames, everyone)) count += 1;
  }
  return count;
}
