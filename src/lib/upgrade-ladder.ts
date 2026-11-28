// The upgrade ladder: what a person has, what they just hit, and the one next step worth showing them.
//
// This is the commercial engine, so it is pure and testable: every surface that offers an upgrade (a limit notice, a
// locked feature, a seat prompt, a usage meter) asks this module what to say instead of writing its own copy of the
// rules. One ladder means the copy, the price and the reason can never disagree between screens.
//
// The ladder mirrors the product's real tiers. A rung is only ever offered once: the engine never proposes a plan the
// person is already on, and never proposes one below it. Declining is respected — a dismissal is remembered per trigger
// and cools down, because long-term revenue is decided by whether the product felt honest, not by how often it nagged.

export const LADDER = ["free", "starter", "personal", "pro", "max"] as const;
export type Rung = (typeof LADDER)[number];

/** The order a rung sits at; unknown tiers sit below free so they never read as "already above" the offer. */
export function rungIndex(rung: string | undefined | null): number {
  const at = LADDER.indexOf((rung ?? "") as Rung);
  return at === -1 ? 0 : at;
}

/** Why an upgrade is being offered. The trigger decides which rung answers it, so a seat prompt never sells Ultra. */
export type Trigger =
  | "limit-reached"
  | "quota-approaching"
  | "feature-locked"
  | "add-teammate"
  | "shared-workflow"
  | "advanced-usage"
  | "concurrency"
  | "machine-capacity";

/** Which rung answers each trigger: the smallest step that actually unblocks the person. */
const ANSWER: Record<Trigger, Rung> = {
  "limit-reached": "starter",
  "quota-approaching": "starter",
  "feature-locked": "personal",
  "add-teammate": "pro",
  "shared-workflow": "pro",
  "advanced-usage": "max",
  concurrency: "max",
  "machine-capacity": "max",
};

/** The offer for a trigger: the rung that answers it, or the next one up when the person is already past it. Never the
 * person's own rung, never a lower one. `null` at the top of the ladder where only Sales can help. */
export function offerFor(current: Rung | string | undefined | null, trigger: Trigger): Rung | null {
  const floor = Math.max(rungIndex(current) + 1, rungIndex(ANSWER[trigger]));
  const next = LADDER[floor];
  if (!next || next === current) return null;
  return next;
}

/** Whether an upgrade prompt should be shown at all right now: the top of the ladder and a live cooldown both say no. */
export function shouldOffer(input: {
  current: Rung | string | undefined | null;
  trigger: Trigger;
  dismissedAt?: number;
  now?: number;
  cooldownMs?: number;
}): boolean {
  if (!offerFor(input.current, input.trigger)) return false;
  const now = input.now ?? Date.now();
  const cooldown = input.cooldownMs ?? DEFAULT_COOLDOWN_MS;
  if (input.dismissedAt === undefined) return true;
  return now - input.dismissedAt >= cooldown;
}

/** A declined prompt stays quiet for a day: long enough to not nag, short enough to return when the need is real again. */
export const DEFAULT_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/** Every dismissal, keyed by trigger, as the surface stores them. */
export type Dismissals = Partial<Record<Trigger, number>>;

/** The dismissals after declining `trigger`, ready to persist. Only the trigger declined is touched. */
export function recordDismissal(current: Dismissals, trigger: Trigger, now = Date.now()): Dismissals {
  return { ...current, [trigger]: now };
}

/** The next rung's headline benefit, so the prompt says what the money buys rather than only that a limit was hit. */
const BENEFIT: Record<Rung, string> = {
  free: "",
  starter: "more machines and every pet",
  personal: "unlimited personal work",
  pro: "a shared workspace with your team",
  max: "high-volume runs and dedicated capacity",
};

export function benefitOf(rung: Rung): string {
  return BENEFIT[rung];
}

/**
 * The downward path when someone declines: the plan they keep, and the honest line about what still works. Never a trap —
 * the copy states the limit plainly so the person can decide to live with it.
 */
export function downsellCopy(rung: Rung | undefined | null): { keep: string; resume: string } {
  const at = rungIndex(rung);
  const keep = at <= rungIndex("free") ? "the free plan" : `${LADDER[at]}`;
  return {
    keep,
    resume: "You can upgrade any time from Plans — nothing is deleted while you stay on this plan.",
  };
}

/** A usage ratio at which the person should hear about the limit before they hit it. */
export const APPROACHING_AT = 0.8;

/** Whether `used / limit` is close enough to warn. A missing or zero limit never warns (unlimited is not a prompt). */
export function approaching(used: number, limit: number | undefined | null): boolean {
  if (!limit || limit <= 0) return false;
  return used / limit >= APPROACHING_AT;
}

/** The meter's fill, clamped so a runaway count cannot paint outside the bar. */
export function meterFill(used: number, limit: number | undefined | null): number {
  if (!limit || limit <= 0) return 0;
  return Math.min(1, Math.max(0, used / limit));
}