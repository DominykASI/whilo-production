export type PlanAudience = "personal" | "enterprise";

/** How the plan is bought: `checkout` opens the signup flow, `sales` opens a conversation. */
export type PlanCta = "checkout" | "sales";

export type PlanId = "individual" | "teams" | "enterprise";

export interface PlanLimit {
  key: string;
  value: string;
}

export interface PlanBenefit {
  key: string;
}

/** One cell of the spec block at the foot of a card: a label key and a display value (or a key for a translated value). */
export interface PlanSpecRow {
  labelKey: string;
  value?: string;
  valueKey?: string;
}

/**
 * A tier the buyer picks inside one card — the card stays one, the tier changes price, limits,
 * benefits and the spec block. `limitKeys`/`benefitKeys`/`specs` replace the plan's own lists when
 * present, so each tier carries its full spec instead of sharing the card's.
 */
export interface PlanCreditTier {
  id: string;
  nameKey: string;
  credits: string;
  /** Approximate token value of the monthly credits, in USD, shown as "up to $X in model tokens". */
  tokenValueUsd?: number;
  priceMonthly: number;
  priceAnnualMonthly: number;
  /** Preselected in the card's dropdown (the tier the marketing pushes). */
  popular?: boolean;
  limitKeys?: PlanLimit[];
  benefitKeys?: PlanBenefit[];
  specs?: PlanSpecRow[];
}

export interface Plan {
  id: PlanId;
  audience: PlanAudience;
  nameKey: string;
  taglineKey: string;
  priceMonthly: number | null;
  priceAnnualMonthly: number | null;
  currency: "USD";
  seats: number | null;
  highlight: boolean;
  badgeKey?: string;
  cta: PlanCta;
  ctaKey: string;
  limitKeys: PlanLimit[];
  benefitKeys: PlanBenefit[];
  /** The spec block at the foot of the card; a credit tier's own `specs` replace it. */
  specs?: PlanSpecRow[];
  /** Set by planWithCreditTier from the picked tier; the card shows it under the price. */
  tokenValueUsd?: number;
  /** Present when the plan lets the buyer choose a tier inside one card. */
  creditTiers?: PlanCreditTier[];
}

export const PLAN_CURRENCY = "USD" as const;

export const PLAN_IDS: readonly PlanId[] = ["individual", "teams", "enterprise"];

// Hosted-computer spec the fleet can actually deliver, sized by Cloud plan tier:
// server/boat.ts picks small/default/large/xlarge (2–16 vCPU, 4–32 GB, 51–251 GB;
// xlarge needs Boat's $100 plan) and server/daytona.ts picks daytona-small/medium/large
// snapshots (1–4 vCPU, 1–8 GB, 3–10 GB; Daytona's org ceiling). Egress is "fair use" —
// no published quota exists to quote.
const HOSTED_MACHINE_SPEC = "2–16 vCPU · 4–32 GB RAM · 51–251 GB storage by plan";

const PLATFORM_BENEFITS: PlanBenefit[] = [
  { key: "plans.benefit.automationEngine" },
  { key: "plans.benefit.automations" },
  { key: "plans.benefit.orchestration" },
];

const computerSpecs = (computers: string): PlanSpecRow[] => [
  { labelKey: "plans.spec.computers", value: computers },
  { labelKey: "plans.spec.perComputer", value: HOSTED_MACHINE_SPEC },
  { labelKey: "plans.spec.egress", valueKey: "plans.spec.fairUse" },
];

const individualLimits = (agents: string, concurrent: string, credits: string): PlanLimit[] => [
  { key: "plans.limit.agents", value: agents },
  { key: "plans.limit.routines", value: "unlimited" },
  { key: "plans.limit.concurrent", value: concurrent },
  { key: "plans.limit.credits", value: credits },
];

const CORE_BENEFITS: PlanBenefit[] = [
  { key: "plans.benefit.everyModel" },
  { key: "plans.benefit.workflows" },
  { key: "plans.benefit.voice" },
  { key: "plans.benefit.hostedComputers" },
];

// Three cards: Individual (Premium / Pro+ / Max / Ultra in one card), Teams (Pro+ / Ultra),
// Enterprise (custom, sold by conversation).
export const PLANS: readonly Plan[] = [
  {
    id: "individual",
    audience: "personal",
    nameKey: "plans.individual.name",
    taglineKey: "plans.individual.tagline",
    priceMonthly: 39,
    priceAnnualMonthly: 31,
    currency: PLAN_CURRENCY,
    seats: 1,
    highlight: true,
    badgeKey: "plans.badge.mostPopular",
    cta: "checkout",
    ctaKey: "plans.cta.startTrial",
    limitKeys: individualLimits("20", "10", "10,000"),
    benefitKeys: [...CORE_BENEFITS, { key: "plans.benefit.computerUse" }, ...PLATFORM_BENEFITS],
    creditTiers: [
      {
        id: "premium",
        nameKey: "plans.credit.premium.name",
        credits: "2,000",
        tokenValueUsd: 25,
        priceMonthly: 10,
        priceAnnualMonthly: 8,
        limitKeys: individualLimits("5", "3", "2,000"),
        benefitKeys: [...CORE_BENEFITS, ...PLATFORM_BENEFITS],
        specs: computerSpecs("1"),
      },
      {
        id: "pro-plus",
        nameKey: "plans.credit.proPlus.name",
        credits: "10,000",
        tokenValueUsd: 110,
        priceMonthly: 39,
        priceAnnualMonthly: 31,
        popular: true,
        limitKeys: individualLimits("20", "10", "10,000"),
        benefitKeys: [...CORE_BENEFITS, { key: "plans.benefit.computerUse" }, ...PLATFORM_BENEFITS],
        specs: computerSpecs("3"),
      },
      {
        id: "max",
        nameKey: "plans.credit.max.name",
        credits: "20,000",
        tokenValueUsd: 220,
        priceMonthly: 99,
        priceAnnualMonthly: 79,
        limitKeys: individualLimits("40", "20", "20,000"),
        benefitKeys: [...CORE_BENEFITS, { key: "plans.benefit.computerUse" }, { key: "plans.benefit.priority" }, ...PLATFORM_BENEFITS],
        specs: computerSpecs("6"),
      },
      {
        id: "ultra",
        nameKey: "plans.credit.ultra.name",
        credits: "40,000",
        tokenValueUsd: 600,
        priceMonthly: 249,
        priceAnnualMonthly: 199,
        limitKeys: individualLimits("100", "40", "40,000"),
        benefitKeys: [...CORE_BENEFITS, { key: "plans.benefit.computerUse" }, { key: "plans.benefit.priority" }, ...PLATFORM_BENEFITS],
        specs: computerSpecs("10"),
      },
    ],
  },
  {
    id: "teams",
    audience: "enterprise",
    nameKey: "plans.teams.name",
    taglineKey: "plans.teams.tagline",
    priceMonthly: 149,
    priceAnnualMonthly: 119,
    currency: PLAN_CURRENCY,
    seats: 10,
    highlight: false,
    badgeKey: "plans.badge.forTeams",
    cta: "checkout",
    ctaKey: "plans.cta.getStarted",
    limitKeys: [
      { key: "plans.limit.seats", value: "10" },
      { key: "plans.limit.agents", value: "40" },
      { key: "plans.limit.concurrent", value: "20" },
      { key: "plans.limit.credits", value: "50,000" },
    ],
    benefitKeys: [
      { key: "plans.benefit.sharedWorkspace" },
      ...CORE_BENEFITS,
      { key: "plans.benefit.computerUse" },
      ...PLATFORM_BENEFITS,
    ],
    creditTiers: [
      {
        id: "team-pro",
        nameKey: "plans.credit.teamPro.name",
        credits: "50,000",
        tokenValueUsd: 250,
        priceMonthly: 149,
        priceAnnualMonthly: 119,
        popular: true,
        limitKeys: [
          { key: "plans.limit.seats", value: "10" },
          { key: "plans.limit.agents", value: "40" },
          { key: "plans.limit.concurrent", value: "20" },
          { key: "plans.limit.credits", value: "50,000" },
        ],
        benefitKeys: [
          { key: "plans.benefit.sharedWorkspace" },
          ...CORE_BENEFITS,
          { key: "plans.benefit.computerUse" },
          ...PLATFORM_BENEFITS,
        ],
        specs: computerSpecs("10"),
      },
      {
        id: "team-ultra",
        nameKey: "plans.credit.teamUltra.name",
        credits: "150,000",
        tokenValueUsd: 1000,
        priceMonthly: 499,
        priceAnnualMonthly: 399,
        limitKeys: [
          { key: "plans.limit.seats", value: "25" },
          { key: "plans.limit.agents", value: "custom" },
          { key: "plans.limit.concurrent", value: "custom" },
          { key: "plans.limit.credits", value: "150,000" },
        ],
        benefitKeys: [
          { key: "plans.benefit.sharedWorkspace" },
          ...CORE_BENEFITS,
          { key: "plans.benefit.computerUse" },
          { key: "plans.benefit.priority" },
          { key: "plans.benefit.auditExport" },
          ...PLATFORM_BENEFITS,
        ],
        specs: computerSpecs("30"),
      },
    ],
  },
  {
    id: "enterprise",
    audience: "enterprise",
    nameKey: "plans.enterprise.name",
    taglineKey: "plans.enterprise.tagline",
    priceMonthly: null,
    priceAnnualMonthly: null,
    currency: PLAN_CURRENCY,
    seats: null,
    highlight: false,
    cta: "sales",
    ctaKey: "plans.cta.talkToSales",
    limitKeys: [
      { key: "plans.limit.seats", value: "custom" },
      { key: "plans.limit.agents", value: "custom" },
      { key: "plans.limit.concurrent", value: "custom" },
      { key: "plans.limit.credits", value: "custom" },
    ],
    benefitKeys: [
      { key: "plans.benefit.everyModel" },
      { key: "plans.benefit.computerUse" },
      ...PLATFORM_BENEFITS,
      { key: "plans.benefit.scim" },
      { key: "plans.benefit.auditExport" },
      { key: "plans.benefit.vpc" },
      { key: "plans.benefit.dedicatedSupport" },
    ],
  },
];

export const PERSONAL_PLANS: readonly Plan[] = PLANS.filter((plan) => plan.audience === "personal");
export const TEAM_PLANS: readonly Plan[] = PLANS.filter((plan) => plan.audience === "enterprise");


/** Black Friday: 50% off the Individual ladder until end of November 2026 (every tier, monthly billing). */
export const BLACK_FRIDAY_PROMO = {
  planId: "individual" as const,
  discountPercent: 50,
  endsAt: "2026-11-30T23:59:59-03:00",
  label: "Black Friday 50% OFF",
} as const;

export function isBlackFridayActive(now = new Date()): boolean {
  return now.getTime() <= Date.parse(BLACK_FRIDAY_PROMO.endsAt);
}

export function promoMonthlyPrice(plan: Plan, now = new Date()): number | null {
  if (plan.id !== BLACK_FRIDAY_PROMO.planId) return null;
  if (!isBlackFridayActive(now)) return null;
  if (plan.priceMonthly === null) return null;
  return Math.round(plan.priceMonthly * (1 - BLACK_FRIDAY_PROMO.discountPercent / 100) * 100) / 100;
}

/** The plan as it stands for the tier the buyer picked: price, limits, benefits, specs and token value follow the choice. */
export function planWithCreditTier(plan: Plan, tierId: string | null): Plan {
  const tier = plan.creditTiers?.find((entry) => entry.id === tierId);
  if (!tier) return plan;
  return {
    ...plan,
    priceMonthly: tier.priceMonthly,
    priceAnnualMonthly: tier.priceAnnualMonthly,
    tokenValueUsd: tier.tokenValueUsd,
    limitKeys: tier.limitKeys ?? plan.limitKeys.map((limit) => (limit.key === "plans.limit.credits" ? { ...limit, value: tier.credits } : limit)),
    benefitKeys: tier.benefitKeys ?? plan.benefitKeys,
    specs: tier.specs ?? plan.specs,
  };
}

export function plan(id: PlanId): Plan {
  const found = PLANS.find((entry) => entry.id === id);
  if (!found) throw new Error(`Unknown plan: ${id}`);
  return found;
}

/** The tier name the server's cloud-plan-tier host stores for a plan id. */
export function planTier(id: PlanId): string {
  if (id === "individual") return "pro";
  if (id === "teams") return "team";
  return id;
}

/** A limit's display value: a raw number stays as written, the two named values are translated by the caller. */
export function isNamedPlanValue(value: string): boolean {
  return value === "unlimited" || value === "custom";
}

export function planValueKey(value: string): string {
  return `plans.value.${value}`;
}

export function planForTier(tier: string | undefined): Plan | undefined {
  if (!tier) return undefined;
  return PLANS.find((entry) => planTier(entry.id) === tier);
}

/** The Whilo Cloud plan tiers this app sells (electron/cloud-home.mjs PLAN_TIERS, plus the Team Cloud tiers
 * team/business), mapped to the marketing credit tier whose token value they advertise. A tier with no clear
 * counterpart — starter and the legacy personal plan — reports no token value rather than guessing one. */
const CLOUD_TIER_CREDIT_TIER: Record<string, string> = {
  pro: "pro-plus",
  max: "max",
  team: "team-pro",
  business: "team-ultra",
};

/** "Up to $X in model tokens" for a Whilo Cloud tier, or undefined when the tier has no credit-tier counterpart. */
export function cloudTierTokenValueUsd(tier: string | null | undefined): number | undefined {
  const creditTierId = tier ? CLOUD_TIER_CREDIT_TIER[tier] : undefined;
  if (!creditTierId) return undefined;
  for (const entry of PLANS) {
    const match = entry.creditTiers?.find((candidate) => candidate.id === creditTierId);
    if (match?.tokenValueUsd != null) return match.tokenValueUsd;
  }
  return undefined;
}

export const PLAN_SALES_EMAIL = "sales@onerall.com";

/** Where a plan's call to action leads: the signup flow that carries the chosen plan, or a conversation. */
export function planCtaHref(plan: Plan): string {
  return plan.cta === "sales" ? `mailto:${PLAN_SALES_EMAIL}?subject=Whilo%20${encodeURIComponent(planIdLabel(plan.id))}` : `/app?signup=1&plan=${plan.id}`;
}

/** The plan's own name for places that have no text catalog at hand, such as a mail subject. */
function planIdLabel(id: PlanId): string {
  if (id === "individual") return "Individual";
  if (id === "teams") return "Teams";
  return "Enterprise";
}
