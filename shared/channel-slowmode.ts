// A channel's slow mode: how long one person must wait between two messages of their own.
//
// The rule is about a person's own last message, not about the channel's traffic — a bot's reply, or a
// different member's line, never makes someone wait. Two exceptions keep the rule from being a trap: whoever
// may manage the channel is never held (they are the ones who set it), and a reply inside a thread the person
// opened is exempt from the parent channel's clock only when the channel's mode is off there.

/** The longest a channel may hold one person between messages: six hours. */
export const SLOWMODE_MAX_SECONDS = 6 * 60 * 60;
/** The steps the picker offers, in seconds; `0` is off. */
export const SLOWMODE_STEPS = [0, 5, 10, 15, 30, 60, 120, 300, 600, 900, 3600, SLOWMODE_MAX_SECONDS] as const;

/** Whether a value is a slow-mode setting the server may store. */
export function isSlowmodeSeconds(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= SLOWMODE_MAX_SECONDS;
}

/** How long one person still has to wait, in milliseconds. `0` means they may send now. */
export function slowmodeWaitMs(input: {
  /** The channel's mode in seconds; `0` or absent is off. */
  seconds: number | undefined | null;
  /** When this person last posted in the channel, in ms; absent when they have not. */
  lastSentAt: number | undefined | null;
  /** Now, in ms. */
  now: number;
  /** Someone who may manage the channel is never held back by it. */
  exempt?: boolean;
}): number {
  const seconds = input.seconds ?? 0;
  if (input.exempt || seconds <= 0) return 0;
  if (input.lastSentAt === undefined || input.lastSentAt === null) return 0;
  const elapsed = input.now - input.lastSentAt;
  // A clock that ran backwards (a stamp in the future) is not a reason to hold someone: it would invent a wait
  // longer than the whole window. Only time actually spent counts.
  if (!Number.isFinite(elapsed) || elapsed < 0) return 0;
  const wait = seconds * 1000 - elapsed;
  return wait > 0 ? wait : 0;
}

/** The nearest whole second at or above a wait, for a message a person actually reads ("wait 7s"). */
export function slowmodeWaitSeconds(waitMs: number): number {
  if (!Number.isFinite(waitMs) || waitMs <= 0) return 0;
  return Math.ceil(waitMs / 1000);
}

/**
 * When this person last posted in the channel, from the channel's rows, newest first. A withdrawn row still
 * counts: taking a message back does not buy back the clock.
 */
export function lastOwnMessageAt(
  messages: readonly { sender?: { id?: string } | null; createdAt?: number }[],
  memberKey: string | null,
): number | undefined {
  if (!memberKey) return undefined;
  let newest: number | undefined;
  for (const message of messages) {
    if (message.sender?.id !== memberKey) continue;
    const at = message.createdAt;
    if (typeof at !== "number" || !Number.isFinite(at)) continue;
    if (newest === undefined || at > newest) newest = at;
  }
  return newest;
}

/** The line a held person sees: "Slow mode: wait 7s", choosing the unit that reads cleanest. */
export function slowmodeWaitLabel(waitMs: number): string {
  const seconds = slowmodeWaitSeconds(waitMs);
  if (seconds <= 0) return "";
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.ceil(seconds / 60);
  return `${minutes}m`;
}