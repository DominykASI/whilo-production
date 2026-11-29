import { track } from "@/lib/analytics";
import { allow, CLOUD_PLAN, CLOUD_TIER, type EventProps } from "@/lib/analytics-allowlist";

/**
 * The money path, instrumented. Everything here answers one question: where does a
 * person stop between opening the app and paying us more? The engineering events in
 * product-events.ts say what the product did; these say what the business did.
 *
 * Every value that could carry a person's own words (a plan name from the Admin, a
 * refusal reason) is squeezed through an allowlist first, so nothing identifying
 * reaches PostHog. Unknown values collapse to "other"/"unknown" rather than shipping
 * free text.
 */

export type UpgradeOutcome = "upgraded" | "pending" | "unconfirmed" | "refused" | "failed";
export type UpgradeSource = "app_usage" | "app_settings" | "app_room";
export type PreviewOutcome = "preview" | "settled" | "browser" | "refused" | "failed";
export type ChurnReason = "feature" | "price" | "setup" | "broken" | "later" | "other";

const UPGRADE_OUTCOME = ["upgraded", "pending", "unconfirmed", "refused", "failed"] as const;
const UPGRADE_SOURCE = ["app_usage", "app_settings", "app_room"] as const;
const PREVIEW_OUTCOME = ["preview", "settled", "browser", "refused", "failed"] as const;
const CHURN_REASON = ["feature", "price", "setup", "broken", "later", "other"] as const;

/** The marketing plans the pricing pages sell, which are not the live Cloud tiers. */
const MARKETING_PLAN = ["individual", "teams", "enterprise"] as const;

const PLAN_OR_NONE = [...CLOUD_PLAN, ...MARKETING_PLAN] as const;
const TIER_OR_NONE = [...CLOUD_TIER, "none", "unknown"] as const;
const BAND = ["ok", "near", "over", "trial", "top", "unknown"] as const;

/** The plan a person is on, as the server names it, never as they typed it. */
const planValue = (plan: string | null | undefined): string => allow(plan ?? "none", PLAN_OR_NONE);

/**
 * The upgrade card was shown. `band` is the usage band that triggered it ("near",
 * "over"...) and is the single most useful slice: which limit makes people pay.
 */
export function upgradeCardShown(tier: string | null | undefined, band: string, source: UpgradeSource): void {
  track("upgrade_card_shown", {
    tier: allow(tier ?? "none", TIER_OR_NONE),
    band: allow(band, BAND),
    source: allow(source, UPGRADE_SOURCE),
  });
}

/** A person dismissed the upgrade card. Free signal: the offer did not land. */
export function upgradeCardDismissed(tier: string | null | undefined, band: string): void {
  track("upgrade_card_dismissed", { tier: allow(tier ?? "none", TIER_OR_NONE), band: allow(band, BAND) });
}

/** The confirm dialog opened (or the flow fell back to the browser). */
export function upgradePreviewed(plan: string | null | undefined, outcome: PreviewOutcome, source: UpgradeSource): void {
  track("upgrade_previewed", {
    plan: planValue(plan),
    outcome: allow(outcome, PREVIEW_OUTCOME),
    source: allow(source, UPGRADE_SOURCE),
  });
}

/**
 * The moment that is actually revenue: the upgrade request came back. `outcome` says
 * whether money moved ("upgraded"), is waiting on the Admin ("pending"), or was refused.
 */
export function upgradeConfirmed(plan: string | null | undefined, outcome: UpgradeOutcome, source: UpgradeSource): void {
  const props: EventProps = {
    plan: planValue(plan),
    outcome: allow(outcome, UPGRADE_OUTCOME),
    source: allow(source, UPGRADE_SOURCE),
  };
  track("upgrade_confirmed", props);
  // A second, narrow event so a dashboard can count paid conversions without
  // filtering on a property — the number the business is judged on.
  if (outcome === "upgraded") {
    track("plan_upgraded", { plan: planValue(plan), source: allow(source, UPGRADE_SOURCE) });
    track("checkout_completed", { plan: planValue(plan), source: allow(source, UPGRADE_SOURCE) });
  }
}

/** A plan was confirmed as moving down, whatever the route (trial end, admin change). */
export function planDowngraded(from: string | null | undefined, to: string | null | undefined): void {
  track("plan_downgraded", { from: planValue(from), to: planValue(to) });
}

/** The cancel survey was submitted. The reason is the whole point of asking. */
export function planCancelled(reason: ChurnReason, plan: string | null | undefined): void {
  track("plan_cancelled", { reason: allow(reason, CHURN_REASON), plan: planValue(plan) });
}

/** A person chose to stay after being offered the exit. Retention, measured. */
export function planKept(plan: string | null | undefined): void {
  track("plan_kept", { plan: planValue(plan) });
}

/** The trial crossed a state line: started, converted to paid, or ran out. */
export function trialTransition(to: "started" | "converted" | "ended", plan: string | null | undefined): void {
  track("trial_transition", { to, plan: planValue(plan) });
}

/** Somebody landed on a public pricing page. The top of the funnel, until now unmeasured. */
export function pricingViewed(surface: "pricing_site" | "plans_page"): void {
  track("pricing_viewed", { surface });
}

/** A plan card's buy button was pressed — intent, before any checkout opens. */
export function planCtaClicked(plan: string, billing: "monthly" | "annual"): void {
  track("plan_cta_clicked", { plan: planValue(plan), billing });
}

/**
 * The workspace grew by seats. Selling more seats to people who already pay is the
 * cheapest revenue there is, and nothing measured it before.
 */
export function seatsAdded(added: number, total: number): void {
  if (added <= 0) return;
  track("seats_added", { added, total });
}