import { describe, expect, it } from "vitest";

import { alwaysOnOfferDue } from "./always-on-offer";
import type { CloudPlanView } from "./cloud-plan";

const free: CloudPlanView = { kind: "free" };
const signedOut: CloudPlanView = { kind: "signed-out" };
const paid: CloudPlanView = { kind: "paid", label: "Pro+", checking: false };

const due = (over: Partial<Parameters<typeof alwaysOnOfferDue>[0]> = {}) => alwaysOnOfferDue({
  cloudHome: false,
  viewerCloudHome: false,
  view: free,
  firstReplyPending: false,
  seen: false,
  moveQuiet: false,
  ...over,
});

describe("alwaysOnOfferDue", () => {
  it("is due once a turn has finished on a free or signed-out desktop account", () => {
    expect(due()).toBe(true);
    expect(due({ view: signedOut })).toBe(true);
  });

  it("waits for the first finished turn — the pitch lands after first value, not before", () => {
    expect(due({ firstReplyPending: true })).toBe(false);
    expect(due({ firstReplyPending: null })).toBe(false);
  });

  it("never shows on a Cloud home or to a paid plan", () => {
    expect(due({ cloudHome: true })).toBe(false);
    expect(due({ viewerCloudHome: true })).toBe(false);
    expect(due({ view: paid })).toBe(false);
    expect(due({ view: { kind: "unknown" } })).toBe(false);
    expect(due({ view: { kind: "connecting" } })).toBe(false);
    expect(due({ view: null })).toBe(false);
  });

  it("is gone for good once dismissed, and quiet while a move settles", () => {
    expect(due({ seen: true })).toBe(false);
    expect(due({ moveQuiet: true })).toBe(false);
    expect(due({ moveQuiet: null })).toBeNull();
  });
});
