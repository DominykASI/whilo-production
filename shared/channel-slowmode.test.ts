import { describe, expect, it } from "vitest";
import {
  SLOWMODE_MAX_SECONDS,
  SLOWMODE_STEPS,
  isSlowmodeSeconds,
  lastOwnMessageAt,
  slowmodeWaitLabel,
  slowmodeWaitMs,
  slowmodeWaitSeconds,
} from "./channel-slowmode.ts";

describe("isSlowmodeSeconds", () => {
  it("accepts whole seconds from off up to the cap", () => {
    for (const value of [0, 5, 60, SLOWMODE_MAX_SECONDS]) expect(isSlowmodeSeconds(value)).toBe(true);
  });

  it("rejects negatives, fractions, past the cap, and non-numbers", () => {
    for (const value of [-1, 2.5, SLOWMODE_MAX_SECONDS + 1, "60", null, undefined, NaN]) {
      expect(isSlowmodeSeconds(value)).toBe(false);
    }
  });

  it("offers only settings it accepts", () => {
    for (const step of SLOWMODE_STEPS) expect(isSlowmodeSeconds(step)).toBe(true);
  });
});

describe("slowmodeWaitMs", () => {
  const now = 1_000_000;

  it("does not hold when the mode is off", () => {
    expect(slowmodeWaitMs({ seconds: 0, lastSentAt: now - 1, now })).toBe(0);
    expect(slowmodeWaitMs({ seconds: null, lastSentAt: now - 1, now })).toBe(0);
    expect(slowmodeWaitMs({ seconds: undefined, lastSentAt: now - 1, now })).toBe(0);
  });

  it("does not hold someone who has not posted yet", () => {
    expect(slowmodeWaitMs({ seconds: 60, lastSentAt: null, now })).toBe(0);
    expect(slowmodeWaitMs({ seconds: 60, now })).toBe(0);
  });

  it("holds for what is left of the window", () => {
    expect(slowmodeWaitMs({ seconds: 60, lastSentAt: now - 20_000, now })).toBe(40_000);
  });

  it("holds for the whole window right after a send", () => {
    expect(slowmodeWaitMs({ seconds: 30, lastSentAt: now, now })).toBe(30_000);
  });

  it("lets the person through once the window has passed", () => {
    expect(slowmodeWaitMs({ seconds: 60, lastSentAt: now - 60_000, now })).toBe(0);
    expect(slowmodeWaitMs({ seconds: 60, lastSentAt: now - 120_000, now })).toBe(0);
  });

  it("never holds whoever manages the channel", () => {
    expect(slowmodeWaitMs({ seconds: 600, lastSentAt: now, now, exempt: true })).toBe(0);
  });

  it("ignores a last-sent time in the future rather than inventing a wait", () => {
    expect(slowmodeWaitMs({ seconds: 60, lastSentAt: now + 5_000, now })).toBe(0);
  });

  it("ignores a non-finite stamp", () => {
    expect(slowmodeWaitMs({ seconds: 60, lastSentAt: NaN, now })).toBe(0);
  });
});

describe("lastOwnMessageAt", () => {
  const rows = [
    { sender: { id: "ana" }, createdAt: 100 },
    { sender: { id: "beto" }, createdAt: 300 },
    { sender: { id: "ana" }, createdAt: 200 },
    { sender: null, createdAt: 400 },
    { sender: { id: "ana" } },
  ];

  it("finds the newest row of that person", () => {
    expect(lastOwnMessageAt(rows, "ana")).toBe(200);
    expect(lastOwnMessageAt(rows, "beto")).toBe(300);
  });

  it("counts a withdrawn row (a sender with no text) as a send", () => {
    expect(lastOwnMessageAt([{ sender: { id: "ana" }, createdAt: 7 }], "ana")).toBe(7);
  });

  it("returns nothing for someone who has not posted, or for no identity", () => {
    expect(lastOwnMessageAt(rows, "caio")).toBeUndefined();
    expect(lastOwnMessageAt(rows, null)).toBeUndefined();
    expect(lastOwnMessageAt([], "ana")).toBeUndefined();
  });

  it("skips rows with no usable timestamp", () => {
    expect(lastOwnMessageAt([{ sender: { id: "ana" }, createdAt: NaN }], "ana")).toBeUndefined();
  });
});

describe("slowmodeWaitLabel", () => {
  it("reads in seconds under a minute and in minutes above it", () => {
    expect(slowmodeWaitLabel(1)).toBe("1s");
    expect(slowmodeWaitLabel(6_400)).toBe("7s");
    expect(slowmodeWaitLabel(59_000)).toBe("59s");
    expect(slowmodeWaitLabel(59_500)).toBe("1m");
    expect(slowmodeWaitLabel(60_000)).toBe("1m");
    expect(slowmodeWaitLabel(60_500)).toBe("2m");
  });

  it("is empty when there is nothing to wait", () => {
    expect(slowmodeWaitLabel(0)).toBe("");
    expect(slowmodeWaitLabel(-10)).toBe("");
    expect(slowmodeWaitLabel(NaN)).toBe("");
  });

  it("rounds a wait up to whole seconds", () => {
    expect(slowmodeWaitSeconds(1)).toBe(1);
    expect(slowmodeWaitSeconds(1_001)).toBe(2);
    expect(slowmodeWaitSeconds(0)).toBe(0);
  });
});