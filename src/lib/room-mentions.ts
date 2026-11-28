// The sidebar's red mention badge for a room, Discord-style: how many of the conversation's unread messages tag
// the person reading it. Detection is the renderer's own (`@you`/the profile name, `@everyone` outside a DM), over
// the same prose mask code spans get, so a tag inside a code block never counts. Client-only: the wire carries no
// per-person mention count, so the badge reads the messages already loaded and the same cursor the New divider uses.
import { isMentionBoundary, isMentionNameContinuation } from "../../shared/mention-boundary";
import { personTagAt, personTagNames, proseOnly } from "../../shared/person-mention";
import type { WireMessage } from "../../shared/wire";
import { firstUnreadMessageId } from "./unread-divider";

const EVERYONE = "everyone";

type MentionLine = Pick<WireMessage, "id" | "role" | "text" | "peerAsk">;

function tagsViewer(text: string, personNames: readonly string[], botNames: readonly string[], everyone: boolean): boolean {
  const prose = proseOnly(text);
  let at = -1;
  while ((at = prose.indexOf("@", at + 1)) !== -1) {
    if (!isMentionBoundary(prose, at)) continue;
    const rest = prose.slice(at + 1);
    if (personTagAt(rest, personNames, botNames) !== undefined) return true;
    if (
      everyone &&
      rest.slice(0, EVERYONE.length).toLowerCase() === EVERYONE &&
      !isMentionNameContinuation(rest.slice(EVERYONE.length))
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Unread messages that mention the reader: their `@you`/profile-name tag, or `@everyone` when `everyone` is set
 * (rooms only — a DM's bots answer to no broadcast). `lastReadMessageId` is the room's read cursor, the same one the
 * New divider anchors on; with none, the cursor falls back to the last message the person wrote, as the divider does.
 */
export function roomMentionCount(options: {
  messages: readonly MentionLine[];
  lastReadMessageId?: string;
  profileName?: string | null;
  /** Room member bot names, so a bot's longer name wins over a same-named person tag. */
  botNames?: readonly string[];
  everyone?: boolean;
}): number {
  const first = firstUnreadMessageId(options.messages, options.lastReadMessageId);
  if (!first) return 0;
  const start = options.messages.findIndex((message) => message.id === first);
  if (start < 0) return 0;
  const personNames = personTagNames(options.profileName);
  const botNames = options.botNames ?? [];
  const everyone = options.everyone !== false;
  let count = 0;
  for (const message of options.messages.slice(start)) {
    if (message.text && tagsViewer(message.text, personNames, botNames, everyone)) count += 1;
  }
  return count;
}
