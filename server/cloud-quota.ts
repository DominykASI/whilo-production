// Whilo Cloud computers bill the operator (Boat or Daytona), so a Cloud home's plan caps them: cloud-desktop hours
// per UTC month and computers awake at once, by tier. The Admin's `computerHours` meter is the billing truth; this
// store is the home's own count of awake minutes, kept in a JSON file so a restart keeps it. Only a Cloud home is
// metered — a desktop on its own Boat/Daytona keys pays the provider itself and is never refused here, and a home
// whose Admin has not named a tier yet is not limited by accident (same rule as host/cloud-plan-tier.ts).
//
// The count is a floor, not the provider's invoice: minutes accrue only while this process sees a computer's idle
// window open, so time a suspended machine spent on before this boot is not in the file.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

import { writeFileAtomic } from "./atomic.ts";

export const CLOUD_QUOTA_FILE = "cloud-computer-quota.json";
/** The `code` on a refused start, `409 { error, code }`: this plan has no cloud-computer room left. `error` is plain
 * text any client can show; it names the plan's limit and upgrade, never the provider behind it. */
export const CLOUD_QUOTA_CODE = "cloud_quota";

/** Home-side ceilings per plan tier, matched to the `computerHours` the Admin publishes per plan
 * (GET /api/public/config → plans[].allowances.computerHours): starter 100, pro 300, max 800, team 300.
 * Team and Business stay uncapped here because the home's own tests pin "no listed tier, no cap" and the
 * team's machine is billed and metered by the Admin; `personal` is no longer sold, so its figure is the
 * last known one. These must stay at or under what the Admin bills for the same plan: the gate exists so
 * a home never runs cloud computers past what its plan includes. */
export const CLOUD_COMPUTER_ALLOWANCES: Record<string, { hoursPerMonth: number; concurrent: number }> = {
  starter: { hoursPerMonth: 100, concurrent: 1 },
  personal: { hoursPerMonth: 80, concurrent: 2 },
  pro: { hoursPerMonth: 300, concurrent: 4 },
  max: { hoursPerMonth: 800, concurrent: 8 },
};

const fileSchema = z.object({
  v: z.literal(1),
  month: z.string().regex(/^\d{4}-\d{2}$/),
  minutes: z.number().nonnegative().max(10_000_000),
});

const monthOf = (now: number) => new Date(now).toISOString().slice(0, 7);
/** The first of next month, UTC: when this month's count starts over. */
function resetsAt(month: string): number {
  const [year, mon] = month.split("-").map(Number);
  return Date.UTC(year, mon, 1);
}

export interface CloudQuotaRefusal {
  error: string;
  code: typeof CLOUD_QUOTA_CODE;
}

export interface CloudQuotaStatus {
  /** The UTC month the count belongs to (`YYYY-MM`). */
  month: string;
  /** When the count starts over: the first of next month, UTC, ISO. */
  resetsAt: string;
  usedMinutes: number;
  /** The plan tier the Admin last named, or null. */
  tier: string | null;
  /** This plan's ceilings, or null when the plan (or this install) has none. */
  allowance: { hoursPerMonth: number; concurrent: number } | null;
  /** Cloud-computer minutes bought through Stripe, added to the plan's monthly hours. */
  purchasedMinutes: number;
  /** Computers with an idle window open now, when the caller knows it. */
  awake: number | null;
}

export interface CloudQuota {
  /** Awake minutes counted for the current UTC month (a stored older month reads as zero). */
  usedMinutes(): number;
  /** Adds awake minutes to the current month and persists; a new month starts the count over. */
  addMinutes(minutes: number): void;
  /** Why one more cloud computer may not start, or null. `awake` counts computers with an idle window open now;
   * `alreadyAwake` says this owner is one of them, so waking it adds no computer to the count. */
  refusal(awake: number, alreadyAwake?: boolean): CloudQuotaRefusal | null;
  /** The admin/settings read of this month's count against the plan's ceiling. */
  status(awake?: number): CloudQuotaStatus;
}

/** Cloud-computer capacity bought through Stripe (server/billing-store.ts): an active subscription's tier and
 * the hours packs' counted minutes, per quota tier. Both are additive to the Admin plan's own allowance. */
export interface CloudQuotaPurchased {
  tier(): string | undefined;
  /** Every hour pack's counted minutes, whatever size was bought: an hour is an hour at the quota gate. */
  minutes(): number;
}

export function createCloudQuota(deps: {
  dataDir: string;
  /** Only a Cloud home is metered; anything else reads and writes nothing and refuses nothing. */
  cloudHome: boolean;
  /** The plan tier the Admin last named (host/cloud-plan-tier.ts); read at each call so a plan change counts at once. */
  tier(): string | undefined;
  /** Stripe-bought capacity; absent when billing is not configured. */
  purchased?: CloudQuotaPurchased;
  /** Free cloud-computer minutes for a home with no plan yet (WHILO_TRIAL_MINUTES): one computer, no monthly reset promise. */
  trialMinutes?: () => number | undefined;
  now?: () => number;
}): CloudQuota {
  const now = deps.now ?? Date.now;
  const file = join(deps.dataDir, CLOUD_QUOTA_FILE);
  let month = monthOf(now());
  let minutes = 0;
  if (deps.cloudHome) {
    try {
      const parsed = fileSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
      if (parsed.success) {
        month = parsed.data.month;
        minutes = parsed.data.minutes;
      }
    } catch {
      // none yet, or unreadable: the month starts empty
    }
  }

  const current = () => monthOf(now());
  const effective = () => (month === current() ? minutes : 0);
  /** The tier the gate meters: the Admin's, or the bigger of it and an active Stripe cloud subscription. */
  const meteredTier = () => {
    const admin = deps.tier();
    const bought = deps.cloudHome ? deps.purchased?.tier() : undefined;
    if (!admin) return bought;
    if (!bought) return admin;
    const adminHours = CLOUD_COMPUTER_ALLOWANCES[admin]?.hoursPerMonth ?? -1;
    const boughtHours = CLOUD_COMPUTER_ALLOWANCES[bought]?.hoursPerMonth ?? -1;
    return boughtHours > adminHours ? bought : admin;
  };
  const planAllowance = () => (deps.cloudHome ? CLOUD_COMPUTER_ALLOWANCES[meteredTier() ?? ""] : undefined);
  const trialAllowance = (): { hoursPerMonth: number; concurrent: number; trial: true } | undefined => {
    const minutes = deps.cloudHome ? deps.trialMinutes?.() : undefined;
    return minutes && minutes > 0 ? { hoursPerMonth: minutes / 60, concurrent: 1, trial: true } : undefined;
  };
  const allowance = () => planAllowance() ?? trialAllowance();
  const purchasedMinutes = () => (deps.cloudHome ? deps.purchased?.minutes() ?? 0 : 0);

  function persist(): void {
    if (!deps.cloudHome) return;
    try {
      writeFileAtomic(file, `${JSON.stringify({ v: 1, month, minutes: Math.round(minutes * 1_000) / 1_000 })}\n`, { mode: 0o600 });
    } catch (error) {
      console.warn(`cloud quota: could not save ${file}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  return {
    usedMinutes: effective,
    addMinutes(add) {
      if (!deps.cloudHome || !(add > 0)) return;
      const at = current();
      if (month !== at) {
        month = at;
        minutes = 0;
      }
      minutes += add;
      persist();
    },
    refusal(awake, alreadyAwake = false) {
      const plan = allowance();
      if (!plan) return null;
      const included = plan.hoursPerMonth * 60 + purchasedMinutes();
      if (effective() >= included) {
        const trial = "trial" in plan && plan.trial === true;
        return {
          code: CLOUD_QUOTA_CODE,
          error: trial
            ? `Your ${deps.trialMinutes?.() ?? ""}-minute cloud computer trial is used up. Upgrade your plan to keep using cloud computers.`
            : `This Cloud's plan includes ${plan.hoursPerMonth} cloud desktop hours a month and this month's are used up. Upgrade your plan to keep using cloud computers.`,
        };
      }
      if (!alreadyAwake && awake >= plan.concurrent) {
        const one = plan.concurrent === 1;
        return {
          code: CLOUD_QUOTA_CODE,
          error: `This Cloud's plan runs ${plan.concurrent} cloud computer${one ? "" : "s"} at once and ${awake} ${awake === 1 ? "is" : "are"} on. Put one to sleep, or upgrade your plan for more.`,
        };
      }
      return null;
    },
    status(awake) {
      const plan = allowance();
      const at = current();
      return {
        month: at,
        resetsAt: new Date(resetsAt(at)).toISOString(),
        usedMinutes: Math.round(effective() * 10) / 10,
        tier: deps.cloudHome ? deps.tier() ?? null : null,
        allowance: plan ? { ...plan } : null,
        purchasedMinutes: Math.round(purchasedMinutes() * 10) / 10,
        awake: awake ?? null,
      };
    },
  };
}
