// The data behind the usage dashboard and chip: the Cloud plan snapshot (tier, included-use meters, trial
// credit) from the desktop bridge, plus this home's counted cloud-desktop minutes from GET
// /api/computers/usage. A remote client or a browser page has no bridge, so plan data stays empty there —
// the chip and dashboard degrade to the quota read alone.
import { useCallback, useEffect, useState } from "react";

import type { CloudCredit, CloudUsage, CloudUsageMeter } from "../../../electron/cloud-home.mjs";
import type { CloudPlanBridge } from "../../../electron/cloud-account.mjs";
import { api, useStore } from "@/state/store";
import { cloudPlanLabel } from "@/lib/cloud-plan";
import { cloudTierTokenValueUsd } from "@/lib/plans";
import type { CloudQuotaStatus } from "@/lib/cloud-quota-offer";
import { useCloudPlanSnapshot } from "../CloudTrialNotice";
import { usageBridge } from "../CloudUsageMeter";
import { cloudHoursView, worstMeter, type CloudHours } from "./usage-format";
import { meterPercent, type MeterBand } from "@/lib/usage-meter";

export interface UsageDashboardData {
  /** True until the first quota read settles; plan data arrives with the bridge snapshot. */
  loading: boolean;
  /** The quota read's failure; plan data has no error channel (the bridge retries on its own). */
  error: string | null;
  refresh: () => void;
  /** The Cloud plan tier ("pro", "max", "team", …), or null while unknown/unpaid. */
  tier: string | null;
  planLabel: string | null;
  /** "Up to $X in model tokens" for the tier, when plans.ts has a credit-tier counterpart. */
  tokenValueUsd: number | undefined;
  /** The plan's included-use meters (computerHours, voice, decisions, x, research, storage). */
  usage: CloudUsage | null;
  /** The trial's AI credit in USD; null when the plan reports none. */
  credit: CloudCredit | null;
  /** This home's counted cloud-desktop hours vs the plan's monthly ceiling. */
  cloudHours: CloudHours | null;
  /** The tightest included-use meter — the chip's "credits" figure. */
  worst: { meter: CloudUsageMeter; percent: number; band: MeterBand } | null;
  anyNear: boolean;
  anyFull: boolean;
  bridge: CloudPlanBridge | undefined;
  teamHome: boolean;
}

export function useUsageDashboard(): UsageDashboardData {
  const { state } = useStore();
  const bridge = usageBridge(state.config?.cloudHome === true);
  const plan = useCloudPlanSnapshot(bridge);
  const usage: CloudUsage | null = plan?.status === "paid" ? plan.usage ?? null : null;
  const credit: CloudCredit | null = plan?.status === "paid" ? plan.credit ?? null : null;

  const [quota, setQuota] = useState<CloudQuotaStatus | null>(null);
  const [quotaLoaded, setQuotaLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    void api<{ cloudQuota?: CloudQuotaStatus | null }>("/api/computers/usage", { background: true })
      .then((answer) => { setQuota(answer?.cloudQuota ?? null); setError(null); })
      .catch((cause) => setError(cause instanceof Error && cause.message ? cause.message : String(cause)))
      .finally(() => setQuotaLoaded(true));
  }, []);

  useEffect(() => {
    refresh();
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  const cloudHours = cloudHoursView(quota, usage);
  const meters = usage?.meters ?? [];
  // The home's quota read names the plan tier too; it is the fallback when the bridge has no paid snapshot.
  const tier = usage?.tier ?? quota?.tier ?? null;
  // computerHours is already the dedicated cloud-hours figure whenever cloudHours has a source.
  const meterWorst = worstMeter(cloudHours ? meters.filter((meter) => meter.kind !== "computerHours") : meters);
  const near = meters.some((meter) => meterPercent(meter) >= 80);
  const full = meters.some((meter) => meterPercent(meter) >= 100) || (cloudHours?.percent ?? 0) >= 100;

  return {
    loading: !quotaLoaded && !error,
    error,
    refresh,
    tier,
    planLabel: tier ? cloudPlanLabel(tier) : null,
    tokenValueUsd: cloudTierTokenValueUsd(tier),
    usage,
    credit,
    cloudHours,
    worst: meterWorst,
    anyNear: near || (cloudHours?.percent ?? 0) >= 80,
    anyFull: full,
    bridge,
    teamHome: Boolean(state.config?.cloudHome && state.config?.team),
  };
}
