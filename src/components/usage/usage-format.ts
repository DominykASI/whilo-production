// Display math for the usage dashboard and chip: percents, bands and compact amounts. Nothing here decides
// entitlement — the Cloud's own relays and the home's quota do; this only reads what they reported.
import type { CloudUsageMeter } from "../../../electron/cloud-home.mjs";
import type { CloudQuotaStatus } from "@/lib/cloud-quota-offer";
import { meterBand, meterPercent, type MeterBand } from "@/lib/usage-meter";
import { formatTokens } from "@/lib/usage";

export interface CloudHours {
  /** Awake hours counted for the current UTC month. */
  used: number;
  max: number;
  percent: number;
  band: MeterBand;
  resetsAt: string | null;
  /** Computers with an idle window open now, when the home reported it. */
  awake: number | null;
  /** True when the numbers are the home's own counted floor (server/cloud-quota.ts), not the provider's meters. */
  counted: boolean;
}

/** The home's metered quota first (server/routes/computer-usage.ts → server/cloud-quota.ts); the plan's
 * computerHours meter is the fallback for installs the home does not meter. */
export function cloudHoursView(quota: CloudQuotaStatus | null | undefined, usage: { meters: readonly CloudUsageMeter[] } | null | undefined): CloudHours | null {
  if (quota?.allowance) {
    const used = quota.usedMinutes / 60;
    const max = quota.allowance.hoursPerMonth;
    const percent = max > 0 ? Math.min(100, Math.floor((used / max) * 100)) : 0;
    return { used, max, percent, band: meterBand(percent), resetsAt: quota.resetsAt, awake: quota.awake, counted: true };
  }
  const meter = usage?.meters.find((entry) => entry.kind === "computerHours");
  if (!meter) return null;
  const percent = meterPercent(meter);
  return { used: meter.used, max: meter.max, percent, band: meterBand(percent), resetsAt: null, awake: null, counted: false };
}

export function worstMeter(meters: readonly CloudUsageMeter[]): { meter: CloudUsageMeter; percent: number; band: MeterBand } | null {
  let worst: { meter: CloudUsageMeter; percent: number; band: MeterBand } | null = null;
  for (const meter of meters) {
    const percent = meterPercent(meter);
    if (!worst || percent > worst.percent) worst = { meter, percent, band: meterBand(percent) };
  }
  return worst;
}

/** A compact "3.2k" / "14.5" amount for chips; whole-ish numbers stay whole. */
export function compactAmount(value: number): string {
  if (!Number.isFinite(value) || value < 0) return "0";
  if (value >= 1000) return formatTokens(value);
  if (Number.isInteger(value)) return String(value);
  return value >= 10 ? value.toFixed(0) : value.toFixed(1).replace(/\.0$/, "");
}

/** Hours as people say them in a chip: "14h", "2.5h". */
export function compactHours(hours: number): string {
  return `${compactAmount(hours)}h`;
}
