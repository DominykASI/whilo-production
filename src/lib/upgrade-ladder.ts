import type { CloudUsage, CloudUsageMeter } from "../../electron/cloud-home.mjs";
import { cloudPlanLabel } from "@/lib/cloud-plan";
import { t } from "@/lib/i18n";
import { meterBand, meterLabel, meterPercent, nextPlan, tightMeters, upgradePath, type MeterBand } from "@/lib/usage-meter";

export type UpgradeLadderReason = "near-limit" | "limit-reached" | "locked-feature" | "seat-pressure" | "trial-ending";
export type UpgradeLadderSurface = "usage-card" | "limit-notice" | "locked-feature" | "seat-prompt";

export interface UpgradeLadderStep {
  tier: string;
  label: string;
  amount: number;
  currency: string;
}

export interface UpgradeLadderView {
  surface: UpgradeLadderSurface;
  reason: UpgradeLadderReason;
  band: MeterBand;
  next: UpgradeLadderStep | null;
  meters: CloudUsageMeter[];
  path: "app" | "browser" | "top";
}

export interface LockedFeatureView {
  feature: string;
  reason: "locked-feature";
  next: UpgradeLadderStep | null;
  path: "app" | "browser" | "top";
}

export interface SeatPromptView {
  reason: "seat-pressure";
  band: MeterBand;
  meter: CloudUsageMeter | null;
  next: UpgradeLadderStep | null;
  path: "app" | "browser" | "top";
  usedSeats: number | null;
  maxSeats: number | null;
}

function toStep(plan: CloudUsage["upgrades"][number] | null): UpgradeLadderStep | null {
  if (!plan) return null;
  return { tier: plan.tier, label: cloudPlanLabel(plan.tier), amount: plan.amount, currency: plan.currency };
}

export function ladderNextStep(usage: CloudUsage | null | undefined): UpgradeLadderStep | null {
  if (!usage) return null;
  return toStep(nextPlan(usage));
}

export function ladderPath(usage: CloudUsage | null | undefined): "app" | "browser" | "top" {
  if (!usage) return "browser";
  return upgradePath(usage);
}

export function ladderMeters(usage: CloudUsage | null | undefined): CloudUsageMeter[] {
  if (!usage) return [];
  return tightMeters(usage);
}

export function limitNoticeView(usage: CloudUsage | null | undefined): UpgradeLadderView | null {
  if (!usage) return null;
  const meters = tightMeters(usage);
  if (!meters.length) return null;
  const band = meters.some((m) => meterPercent(m) >= 100) ? "full" : "near";
  const reason: UpgradeLadderReason = band === "full" ? "limit-reached" : "near-limit";
  return {
    surface: "limit-notice",
    reason,
    band,
    next: ladderNextStep(usage),
    meters,
    path: ladderPath(usage),
  };
}

export function lockedFeatureView(usage: CloudUsage | null | undefined, feature: string): LockedFeatureView {
  return {
    feature,
    reason: "locked-feature",
    next: ladderNextStep(usage),
    path: ladderPath(usage),
  };
}

function seatMeter(usage: CloudUsage | null | undefined): CloudUsageMeter | null {
  if (!usage) return null;
  return usage.meters.find((m) => (m as any).kind === "seats") ?? null;
}

export function seatPromptView(usage: CloudUsage | null | undefined): SeatPromptView | null {
  if (!usage) return null;
  const meter = seatMeter(usage);
  const band = meter ? meterBand(meterPercent(meter)) : "ok";
  if (band === "ok") return null;
  const usedSeats = meter ? Math.min(meter.used, meter.max) : null;
  const maxSeats = meter ? meter.max : null;
  return {
    reason: "seat-pressure",
    band,
    meter,
    next: ladderNextStep(usage),
    path: ladderPath(usage),
    usedSeats,
    maxSeats,
  };
}

export function ladderHeadline(view: Pick<UpgradeLadderView, "reason" | "next"> | Pick<LockedFeatureView, "reason" | "next" | "feature">): string {
  if (view.reason === "locked-feature") {
    return view.next
      ? t("upgradeLadder.lockedFeature.withPlan", { feature: (view as LockedFeatureView).feature, plan: view.next.label })
      : t("upgradeLadder.lockedFeature.generic", { feature: (view as LockedFeatureView).feature });
  }
  if (view.reason === "limit-reached") return view.next ? t("upgradeLadder.limitReached.withPlan", { plan: view.next.label }) : t("upgradeLadder.limitReached.generic");
  if (view.reason === "near-limit") return view.next ? t("upgradeLadder.nearLimit.withPlan", { plan: view.next.label }) : t("upgradeLadder.nearLimit.generic");
  if (view.reason === "seat-pressure") return view.next ? t("upgradeLadder.seatPressure.withPlan", { plan: view.next.label }) : t("upgradeLadder.seatPressure.generic");
  return view.next ? t("upgradeLadder.trialEnding.withPlan", { plan: view.next.label }) : t("usageMeter.upgrade");
}

export function ladderBody(view: UpgradeLadderView | SeatPromptView): string {
  if (view.reason === "seat-pressure") {
    const seat = view as SeatPromptView;
    if (seat.usedSeats !== null && seat.maxSeats !== null) {
      return t(seat.band === "full" ? "upgradeLadder.seatPressure.bodyFull" : "upgradeLadder.seatPressure.bodyNear", {
        used: String(seat.usedSeats),
        max: String(seat.maxSeats),
      });
    }
  }
  if ("meters" in view && view.meters.length) {
    const names = view.meters.map((m) => meterLabel(m.kind)).join(", ");
    return t(view.band === "full" ? "upgradeLadder.limitReached.body" : "upgradeLadder.nearLimit.body", { meters: names });
  }
  return t("upgradeLadder.nearLimit.generic");
}
