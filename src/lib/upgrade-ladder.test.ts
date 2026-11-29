import { describe, expect, it, vi } from "vitest";
import type { CloudUsage } from "../../electron/cloud-home.mjs";

vi.mock("@/lib/i18n", () => ({
  t: (key: string, vars?: Record<string, string>) => vars ? `${key}:${JSON.stringify(vars)}` : key,
}));
vi.mock("@/lib/cloud-plan", () => ({
  cloudPlanLabel: (tier?: string) => tier ? tier.toUpperCase() : "Plan",
}));

import { ladderNextStep, limitNoticeView, lockedFeatureView, seatPromptView, ladderHeadline, ladderBody } from "./upgrade-ladder";

const meter = (kind: any, used: number, max: number) => ({ kind, used, max });
const usage = (meters: any[], upgrades: any[] = [{ tier: "pro", amount: 2900, currency: "usd" }]): CloudUsage =>
  ({ tier: "starter", meters, upgrades, resetsAt: Date.UTC(2026, 11, 1) } as any);

describe("upgrade-ladder", () => {
  it("picks next step from upgrades", () => {
    expect(ladderNextStep(usage([]))).toMatchObject({ tier: "pro", label: "PRO" });
    expect(ladderNextStep(null)).toBeNull();
  });

  it("builds limit notice view for tight meters", () => {
    const view = limitNoticeView(usage([meter("computerHours", 90, 100)]));
    expect(view?.reason).toBe("near-limit");
    expect(view?.band).toBe("near");
    expect(view?.next?.tier).toBe("pro");
  });

  it("marks full limit as limit-reached", () => {
    const view = limitNoticeView(usage([meter("voice", 100, 100)]));
    expect(view?.reason).toBe("limit-reached");
    expect(view?.band).toBe("full");
  });

  it("returns null when no meter is tight", () => {
    expect(limitNoticeView(usage([meter("voice", 10, 100)]))).toBeNull();
  });

  it("builds locked feature view", () => {
    const view = lockedFeatureView(usage([]), "Phone bridge");
    expect(view.reason).toBe("locked-feature");
    expect(view.feature).toBe("Phone bridge");
    expect(view.next?.tier).toBe("pro");
  });

  it("builds seat prompt view when seats are tight", () => {
    const view = seatPromptView(usage([meter("seats", 9, 10)]));
    expect(view?.reason).toBe("seat-pressure");
    expect(view?.band).toBe("near");
    expect(view?.usedSeats).toBe(9);
    expect(view?.maxSeats).toBe(10);
  });

  it("returns null seat prompt when seats ok or absent", () => {
    expect(seatPromptView(usage([meter("seats", 2, 10)]))).toBeNull();
    expect(seatPromptView(usage([meter("voice", 90, 100)]))).toBeNull();
  });

  it("formats headlines and bodies", () => {
    const near = limitNoticeView(usage([meter("computerHours", 90, 100)]))!;
    expect(ladderHeadline(near)).toContain("upgradeLadder.nearLimit.withPlan");
    expect(ladderBody(near)).toContain("upgradeLadder.nearLimit.body");
    const locked = lockedFeatureView(usage([]), "Phone bridge");
    expect(ladderHeadline(locked)).toContain("upgradeLadder.lockedFeature.withPlan");
  });
});
