import type { WireMessage } from "../../shared/wire.js";

/**
 * Withdrawing a line, without breaking the conversation around it.
 *
 * Neither Discord nor the reference app deletes the row: replies point at it, and a hole would detach every
 * answer that followed. So a withdrawn message becomes a tombstone — the row stays, `text` is gone from
 * storage, and `deletedAt` marks it. What readers may do with a tombstone is decided here, not in a component.
 */

export type MessageLine = Pick<WireMessage, "role" | "kind" | "text" | "deletedAt" | "editHistory" | "at">;

/** Whether this line is withdrawn. A tombstone keeps its role and kind so the layout does not move. */
export function isWithdrawn(message: Pick<MessageLine, "deletedAt">): boolean {
  return typeof message.deletedAt === "number";
}

/** Who may withdraw a line. Only the person who wrote it, only text, and only while the room still holds it. */
export function mayWithdraw(
  message: Pick<MessageLine, "role" | "kind" | "deletedAt">,
  viewer: { email?: string | null; admin?: boolean } | null | undefined,
  author: string | null | undefined,
): boolean {
  if (isWithdrawn(message)) return false;
  if (message.role !== "user" || message.kind !== "text") return false;
  if (!viewer) return false;
  if (viewer.admin) return true;
  return Boolean(viewer.email && author && viewer.email.toLowerCase() === author.toLowerCase());
}

/** The words to show in the row, or null when the row is a tombstone (the component draws its own line). */
export function visibleText(message: MessageLine): string | null {
  return isWithdrawn(message) ? null : (message.text ?? null);
}

/**
 * The patch that withdraws a line: `text` is cleared so the words leave storage, and `deletedAt` marks it.
 * Attachments and cards go with it — a withdrawn message must not keep a picture of what it said.
 */
export function withdrawalPatch(at: number): {
  text: undefined;
  attachments: undefined;
  card: undefined;
  deletedAt: number;
} {
  return { text: undefined, attachments: undefined, card: undefined, deletedAt: at };
}

/** How many past versions the history keeps. Older ones fall off rather than growing a transcript forever. */
export const HISTORY_LIMIT = 20;

/**
 * The edit history after one more edit. A repeated edit to the same words is not a new version, and an edit
 * that only fixes whitespace is not one either — otherwise holding Backspace fills the history with noise.
 */
export function withEditHistory(
  history: ReadonlyArray<{ text: string; at: number }> | undefined,
  previous: string | null | undefined,
  at: number,
): Array<{ text: string; at: number }> | undefined {
  const before = (previous ?? "").trim();
  if (!before) return history ? [...history] : undefined;
  const kept = history ? [...history] : [];
  if (kept.length && kept[kept.length - 1]!.text.trim() === before) return kept;
  const next = [...kept, { text: before, at }];
  return next.length > HISTORY_LIMIT ? next.slice(next.length - HISTORY_LIMIT) : next;
}

/** Whether to offer "edited" under the row: a line that has been changed at least once. */
export function wasEdited(message: Pick<MessageLine, "editHistory" | "deletedAt">): boolean {
  return !isWithdrawn(message) && (message.editHistory?.length ?? 0) > 0;
}

/** The versions newest first, for the history panel. */
export function historyNewestFirst(message: Pick<MessageLine, "editHistory">): Array<{ text: string; at: number }> {
  return [...(message.editHistory ?? [])].reverse();
}

/** A tombstone's words, in the reader's language. Kept here so every surface says it the same way. */
export function tombstoneLine(speaker: "you" | "other"): "chat.withdrawnByYou" | "chat.withdrawnByOther" {
  return speaker === "you" ? "chat.withdrawnByYou" : "chat.withdrawnByOther";
}