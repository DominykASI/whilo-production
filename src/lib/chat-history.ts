// Browser-style Back/Forward over the chats this window opened: a bot's conversation or a channel.
// Memory only; `exists` tells whether a chat can still open, so Back and Forward step over a deleted
// bot or channel. Ported from the reference's `chat-history.ts`.

/** A chat that the window opened: an agent chat or a channel/room. */
export type ChatHistoryEntry = { kind: "bot" | "group"; id: string };

/** The oldest visits drop off after this many, as in a browser tab. */
const HISTORY_LIMIT = 50;

function sameEntry(a: ChatHistoryEntry | undefined, b: ChatHistoryEntry | undefined): boolean {
  return a !== undefined && b !== undefined && a.kind === b.kind && a.id === b.id;
}

export function createChatHistory(exists: (entry: ChatHistoryEntry) => boolean) {
  let entries: ChatHistoryEntry[] = [];
  let index = -1;

  /**
   * The index of the nearest chat in that direction that can still open, or -1. A skipped chat can
   * leave the open chat on both sides of it, so the open chat is skipped too.
   */
  function nearest(offset: 1 | -1): number {
    const open = entries[index];
    for (let at = index + offset; at >= 0 && at < entries.length; at += offset) {
      const entry = entries[at];
      if (entry && exists(entry) && !sameEntry(entry, open)) return at;
    }
    return -1;
  }

  return {
    /** The chat that Back opens. */
    previous: (): ChatHistoryEntry | undefined => entries[nearest(-1)],
    /** The chat that Forward opens. */
    next: (): ChatHistoryEntry | undefined => entries[nearest(1)],
    nearest,
    entryAt: (at: number): ChatHistoryEntry | undefined => entries[at],
    /**
     * Records the chat that is open now. A move to `target` that opened it keeps the history, so
     * Forward still works after Back. Any other chat drops the forward entries, as a browser does.
     */
    record(entry: ChatHistoryEntry, target: number | null) {
      if (target !== null && sameEntry(entries[target], entry)) {
        index = target;
        return;
      }
      if (sameEntry(entries[index], entry)) return;
      entries = [...entries.slice(0, index + 1), entry].slice(-HISTORY_LIMIT);
      index = entries.length - 1;
    },
  };
}

/**
 * The key of Back or Forward: ⌘[ and ⌘] on macOS, Alt+← and Alt+→ elsewhere, as in a browser. Alt+←
 * in a text field stays with the field.
 */
export function chatHistoryShortcut(
  event: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey" | "target">,
  mac: boolean,
): "back" | "forward" | undefined {
  if (event.shiftKey) return undefined;
  if (mac) {
    if (!event.metaKey || event.altKey || event.ctrlKey) return undefined;
    return event.key === "[" ? "back" : event.key === "]" ? "forward" : undefined;
  }
  if (!event.altKey || event.metaKey || event.ctrlKey || editableTarget(event.target)) return undefined;
  return event.key === "ArrowLeft" ? "back" : event.key === "ArrowRight" ? "forward" : undefined;
}

function editableTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}
