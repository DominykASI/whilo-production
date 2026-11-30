// What this server sells through Stripe, and what a paid session grants. The catalog mirrors the prices the
// marketing pages show (src/lib/plans.ts, src/lib/monetization.ts); a Stripe Price id from STRIPE_PRICE_<KEY>
// always wins over the inline amount, so the dashboard catalog can reprice without a deploy.
//
// Grants land in billing-store.ts: plan subscriptions mark the buyer's plan active, credit packs add credits,
// cloud subscriptions raise this home's cloud-computer tier and cloud-hours packs add counted hours the
// cloud-quota gate reads (server/cloud-quota.ts `purchased`). Provisioning of a Cloud home stays with the Admin —
// nothing here creates machines.

export type BillingKind = "plan" | "credits" | "cloud" | "cloud-hours";
export type BillingMode = "subscription" | "payment";

export interface BillingProduct {
  /** Stable id sent to Stripe as `whilo_product` metadata and echoed by checkout calls. */
  key: string;
  kind: BillingKind;
  label: string;
  mode: BillingMode;
  /** Subscription interval; null for one-time payments. */
  interval: "month" | "year" | null;
  /** Cents per unit (per month/year for subscriptions, per pack for credits, per hour for cloud-hours). */
  unitAmount: number;
  currency: "usd";
  /** Credits granted by a `credits` pack. */
  credits?: number;
  /** The marketing plan a `plan` subscription buys: card id and the credit tier inside it. */
  plan?: { id: string; tierId: string | null };
  /** The cloud-computer tier a `cloud` subscription or `cloud-hours` pack feeds (server/cloud-quota.ts names). */
  cloudTier?: string;
  /** cloud-hours only: hours one unit buys (the checkout quantity multiplies it). */
  hoursPerUnit?: number;
}

interface PlanPrice { monthly: number; annualMonthly: number }

/** src/lib/plans.ts prices, in dollars. Individual tiers and Teams tiers; Enterprise is sold by conversation. */
const PLAN_PRICES: Record<string, PlanPrice> = {
  "individual:premium": { monthly: 10, annualMonthly: 8 },
  "individual:pro-plus": { monthly: 39, annualMonthly: 31 },
  "individual:max": { monthly: 99, annualMonthly: 79 },
  "individual:ultra": { monthly: 249, annualMonthly: 199 },
  "teams:team-pro": { monthly: 149, annualMonthly: 119 },
  "teams:team-ultra": { monthly: 499, annualMonthly: 399 },
};

const PLAN_LABELS: Record<string, string> = {
  "individual:premium": "Whilo Individual — Premium",
  "individual:pro-plus": "Whilo Individual — Pro+",
  "individual:max": "Whilo Individual — Max",
  "individual:ultra": "Whilo Individual — Ultra",
  "teams:team-pro": "Whilo Teams — Pro+",
  "teams:team-ultra": "Whilo Teams — Ultra",
};

/** Credit top-up packs, priced near the plans' included-credit rate (~$0.0039 per credit on Pro+),
 * scaling to ~$0.003 per credit on the largest pack. */
const CREDIT_PACKS: ReadonlyArray<{ key: string; label: string; usd: number; credits: number }> = [
  { key: "credits-s", label: "Whilo credits — 2,500", usd: 10, credits: 2_500 },
  { key: "credits-m", label: "Whilo credits — 7,000", usd: 25, credits: 7_000 },
  { key: "credits-l", label: "Whilo credits — 15,000", usd: 50, credits: 15_000 },
  { key: "credits-xl", label: "Whilo credits — 32,000", usd: 100, credits: 32_000 },
  { key: "credits-xxl", label: "Whilo credits — 80,000", usd: 250, credits: 80_000 },
  { key: "credits-xxxl", label: "Whilo credits — 170,000", usd: 500, credits: 170_000 },
  { key: "credits-max", label: "Whilo credits — 340,000", usd: 1_000, credits: 340_000 },
];

/** Cloud-computer monthly subscriptions, one per quota tier server/cloud-quota.ts still sells
 * (personal is retired there; team/business stay Admin-metered and uncapped). Prices mirror the Servers
 * tab's monthly rental figures (src/lib/monetization.ts RENTAL_TIERS); a Stripe Price id overrides them. */
const CLOUD_PLANS: ReadonlyArray<{ tier: string; label: string; usd: number }> = [
  { tier: "starter", label: "Whilo Cloud Computer — Starter", usd: 19 },
  { tier: "pro", label: "Whilo Cloud Computer — Pro", usd: 59 },
  { tier: "max", label: "Whilo Cloud Computer — Max", usd: 109 },
];

/** Hourly cloud-computer rentals, the same tiers and per-hour prices the Servers tab advertises
 * (src/lib/monetization.ts RENTAL_TIERS), mapped to the quota tier each size bills as. */
const CLOUD_HOURS: ReadonlyArray<{ rental: string; tier: string; label: string; centsPerHour: number }> = [
  { rental: "nano", tier: "starter", label: "Cloud computer hours — Nano", centsPerHour: 5 },
  { rental: "standard", tier: "personal", label: "Cloud computer hours — Premium", centsPerHour: 9 },
  { rental: "pro", tier: "pro", label: "Cloud computer hours — Pro+", centsPerHour: 17 },
  { rental: "max", tier: "max", label: "Cloud computer hours — Max", centsPerHour: 33 },
  { rental: "dedicated", tier: "max", label: "Cloud computer hours — Dedicated", centsPerHour: 65 },
];

export const CLOUD_HOURS_MAX = 744;

export function billingProducts(): BillingProduct[] {
  const products: BillingProduct[] = [];
  for (const [id, prices] of Object.entries(PLAN_PRICES)) {
    const [planId, tierId] = id.split(":");
    for (const interval of ["month", "year"] as const) {
      const dollars = interval === "month" ? prices.monthly : prices.annualMonthly * 12;
      products.push({
        key: `plan-${id.replace(":", "-")}-${interval}`,
        kind: "plan",
        label: `${PLAN_LABELS[id]} — ${interval === "month" ? "monthly" : "annual"}`,
        mode: "subscription",
        interval,
        unitAmount: Math.round(dollars * 100),
        currency: "usd",
        plan: { id: planId!, tierId },
      });
    }
  }
  for (const pack of CREDIT_PACKS) {
    products.push({
      key: pack.key, kind: "credits", label: pack.label, mode: "payment", interval: null,
      unitAmount: pack.usd * 100, currency: "usd", credits: pack.credits,
    });
  }
  for (const plan of CLOUD_PLANS) {
    products.push({
      key: `cloud-${plan.tier}`, kind: "cloud", label: plan.label, mode: "subscription", interval: "month",
      unitAmount: plan.usd * 100, currency: "usd", cloudTier: plan.tier,
    });
  }
  for (const hours of CLOUD_HOURS) {
    products.push({
      key: `cloud-hours-${hours.rental}`, kind: "cloud-hours", label: hours.label, mode: "payment", interval: null,
      unitAmount: hours.centsPerHour, currency: "usd", cloudTier: hours.tier, hoursPerUnit: 1,
    });
  }
  return products;
}

const BY_KEY = new Map(billingProducts().map((product) => [product.key, product]));

export function billingProduct(key: string): BillingProduct | null {
  return BY_KEY.get(key) ?? null;
}

/** STRIPE_PRICE_<KEY> with the key uppercased and dashes as underscores: `plan-individual-pro-plus-month` →
 * STRIPE_PRICE_PLAN_INDIVIDUAL_PRO_PLUS_MONTH. */
export function stripePriceEnv(product: BillingProduct, env: NodeJS.ProcessEnv = process.env): string | null {
  const name = `STRIPE_PRICE_${product.key.toUpperCase().replaceAll("-", "_")}`;
  const value = env[name]?.trim();
  return value || null;
}

/** The `quantity` a checkout call may ask for: subscriptions and packs sell one unit; cloud-hours sell 1..744. */
export function checkoutQuantity(product: BillingProduct, raw: unknown): number | null {
  if (product.kind !== "cloud-hours") return 1;
  const quantity = typeof raw === "number" && Number.isInteger(raw) ? raw : typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : NaN;
  return Number.isInteger(quantity) && quantity >= 1 && quantity <= CLOUD_HOURS_MAX ? quantity : null;
}
