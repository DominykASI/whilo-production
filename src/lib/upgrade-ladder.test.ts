import { describe, expect, it } from "vitest";
import {
  APPROACHING_AT,
  DEFAULT_COOLDOWN_MS,
  LADDER,
  approaching,
  benefitOf,
  downsellCopy,
  meterFill,
  offerFor,
  recordDismissal,
  rungIndex,
  shouldOffer,
  type Trigger,
} from "./upgrade-ladder";

const TRIGGERS: Trigger[] = [
  "limit-reached",
  "quota-approaching",
  "feature-locked",
  "add-teammate",
  "shared-workflow",
  "advanced-usage",
  "concurrency",
  "machine-capacity",
];

describe("the ladder itself", () => {
  it("is the product's real tiers, cheapest first", () => {
    expect(LADDER).toEqual(["free", "starter", "personal", "pro", "max"]);
  });

  it("orders known rungs by position", () => {
    expect(rungIndex("free")).toBe(0);
    expect(rungIndex("max")).toBe(4);
  });

  it("treats an unknown or missing tier as below free, never as already upgraded", () => {
    expect(rungIndex(undefined)).toBe(0);
    expect(rungIndex("nonsense")).toBe(0);
  });
});

describe("offerFor", () => {
  it("never offers the plan the person is already on", () => {
    for (const trigger of TRIGGERS) {
      for (const current of LADDER) {
        expect(offerFor(current, trigger)).not.toBe(current);
      }
    }
  });

  it("never offers a rung below the person's own plan", () => {
    for (const trigger of TRIGGERS) {
      for (const current of LADDER) {
        const next = offerFor(current, trigger);
        if (next) expect(rungIndex(next)).toBeGreaterThan(rungIndex(current));
      }
    }
  });

  it("offers the smallest step that unblocks the trigger", () => {
    expect(offerFor("free", "limit-reached")).toBe("starter");
    expect(offerFor("free", "feature-locked")).toBe("personal");
    expect(offerFor("free", "add-teammate")).toBe("pro");
    expect(offerFor("free", "concurrency")).toBe("max");
  });

  it("skips past a rung the person already owns", () => {
    expect(offerFor("pro", "limit-reached")).toBe("max");
    expect(offerFor("personal", "add-teammate")).toBe("pro");
  });

  it("returns null at the top of the ladder, where only Sales can help", () => {
    for (const trigger of TRIGGERS) expect(offerFor("max", trigger)).toBeNull();
  });
});

describe("shouldOffer", () => {
  it("shows a prompt when nothing has been declined", () => {
    expect(shouldOffer({ current: "free", trigger: "limit-reached" })).toBe(true);
  });

  it("never shows a prompt when there is no rung left to offer", () => {
    expect(shouldOffer({ current: "max", trigger: "limit-reached" })).toBe(false);
  });

  it("stays quiet inside the cooldown after a decline", () => {
    const now = 1_000_000_000_000;
    expect(
      shouldOffer({ current: "free", trigger: "limit-reached", dismissedAt: now - 1, now }),
    ).toBe(false);
  });

  it("returns after the cooldown, because the need can be real again", () => {
    const now = 1_000_000_000_000;
    expect(
      shouldOffer({
        current: "free",
        trigger: "limit-reached",
        dismissedAt: now - DEFAULT_COOLDOWN_MS,
        now,
      }),
    ).toBe(true);
  });

  it("honours a caller's own cooldown", () => {
    const now = 1_000_000_000_000;
    expect(
      shouldOffer({
        current: "free",
        trigger: "limit-reached",
        dismissedAt: now - 5000,
        now,
        cooldownMs: 1000,
      }),
    ).toBe(true);
  });
});

describe("recordDismissal", () => {
  it("touches only the trigger declined", () => {
    const before = { concurrency: 42 };
    const after = recordDismissal(before, "limit-reached", 7);
    expect(after).toEqual({ concurrency: 42, "limit-reached": 7 });
    expect(before).toEqual({ concurrency: 42 });
  });
});

describe("copy", () => {
  it("names a benefit for every rung the engine can actually offer", () => {
    for (const rung of LADDER.slice(1)) expect(benefitOf(rung).length).toBeGreaterThan(0);
  });

  it("states what still works when someone declines", () => {
    const free = downsellCopy("free");
    expect(free.keep).toBe("the free plan");
    expect(free.resume).toMatch(/upgrade any time/i);
  });

  it("names the paid plan a person keeps when they decline a higher one", () => {
    expect(downsellCopy("starter").keep).toBe("starter");
  });
});

describe("usage meters", () => {
  it("warns as the limit approaches, not before", () => {
    expect(approaching(79, 100)).toBe(false);
    expect(approaching(80, 100)).toBe(true);
    expect(approaching(100, 100)).toBe(true);
    expect(APPROACHING_AT).toBe(0.8);
  });

  it("never warns on an unlimited plan", () => {
    expect(approaching(9999, undefined)).toBe(false);
    expect(approaching(9999, 0)).toBe(false);
    expect(approaching(9999, null)).toBe(false);
  });

  it("fills the bar between zero and one, however wild the count", () => {
    expect(meterFill(50, 100)).toBe(0.5);
    expect(meterFill(0, 100)).toBe(0);
    expect(meterFill(9999, 100)).toBe(1);
    expect(meterFill(50, undefined)).toBe(0);
    expect(meterFill(-5, 100)).toBe(0);
  });
});
