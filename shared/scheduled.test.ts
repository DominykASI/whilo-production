import { describe, expect, it } from "vitest";

import { dueScheduledMessages, isScheduledMessageStatus, isScheduledSendAt, SCHEDULED_MESSAGE_MAX_AHEAD_MS } from "./scheduled.ts";

const NOW = 1_800_000_000_000;

describe("isScheduledSendAt", () => {
  it("accepts a finite time in the future within the horizon", () => {
    expect(isScheduledSendAt(NOW + 60_000, NOW)).toBe(true);
    expect(isScheduledSendAt(NOW + SCHEDULED_MESSAGE_MAX_AHEAD_MS, NOW)).toBe(true);
  });

  it("refuses the present, the past and non-times", () => {
    expect(isScheduledSendAt(NOW, NOW)).toBe(false);
    expect(isScheduledSendAt(NOW - 1, NOW)).toBe(false);
    expect(isScheduledSendAt(NOW + SCHEDULED_MESSAGE_MAX_AHEAD_MS + 1, NOW)).toBe(false);
    expect(isScheduledSendAt("1800000060000", NOW)).toBe(false);
    expect(isScheduledSendAt(NaN, NOW)).toBe(false);
    expect(isScheduledSendAt(Infinity, NOW)).toBe(false);
    expect(isScheduledSendAt(null, NOW)).toBe(false);
  });
});

describe("dueScheduledMessages", () => {
  const items = [
    { id: "a", sendAt: NOW + 10, status: "pending" },
    { id: "b", sendAt: NOW - 5, status: "pending" },
    { id: "c", sendAt: NOW - 1, status: "sent" },
    { id: "d", sendAt: NOW + 20, status: "canceled" },
    { id: "e", sendAt: NOW, status: "pending" },
  ];

  it("returns only pending records at or before now, oldest first", () => {
    expect(dueScheduledMessages(items, NOW).map((item) => item.id)).toEqual(["b", "e"]);
  });

  it("returns nothing before the first sendAt", () => {
    expect(dueScheduledMessages(items, NOW - 6)).toEqual([]);
  });
});

describe("isScheduledMessageStatus", () => {
  it("knows the three statuses", () => {
    expect(isScheduledMessageStatus("pending")).toBe(true);
    expect(isScheduledMessageStatus("sent")).toBe(true);
    expect(isScheduledMessageStatus("canceled")).toBe(true);
    expect(isScheduledMessageStatus("queued")).toBe(false);
    expect(isScheduledMessageStatus(1)).toBe(false);
  });
});
