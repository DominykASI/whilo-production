// Scheduled ("send later") messages: the rules both the server's sweep and the client's picker share.
// Every function takes `now` explicitly so tests and the picker never read the clock themselves.

import type { ScheduledMessage, ScheduledMessageStatus } from "./wire.ts";

export const SCHEDULED_MESSAGE_STATUSES = ["pending", "sent", "canceled"] as const;

/** The furthest ahead a send may be scheduled: one year. */
export const SCHEDULED_MESSAGE_MAX_AHEAD_MS = 366 * 24 * 60 * 60 * 1000;

/** Delivery attempts before the sweep gives up and cancels the record. */
export const SCHEDULED_MESSAGE_MAX_ATTEMPTS = 10;

export function isScheduledMessageStatus(value: unknown): value is ScheduledMessageStatus {
  return typeof value === "string" && (SCHEDULED_MESSAGE_STATUSES as readonly string[]).includes(value);
}

/** Whether `value` is a send time a person may pick: a finite epoch ms strictly in the future and no further
 * than `maxAheadMs` out. `now` is the caller's clock. */
export function isScheduledSendAt(value: unknown, now: number, maxAheadMs: number = SCHEDULED_MESSAGE_MAX_AHEAD_MS): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > now && value <= now + maxAheadMs;
}

/** The pending records due at `now`, oldest send first. */
export function dueScheduledMessages<T extends Pick<ScheduledMessage, "sendAt" | "status">>(
  items: readonly T[],
  now: number,
): T[] {
  return items
    .filter((item) => item.status === "pending" && item.sendAt <= now)
    .sort((a, b) => a.sendAt - b.sendAt);
}
