// Per-provider (engine) usage for the dots surfaces: GET /api/usage?groupBy=engine over a period,
// the same ledger the Usage page's "Provider" grouping reads. Display only — nothing here decides
// entitlement; provider limits stay with each engine's own snapshot and the plan's relays.
import { useCallback, useEffect, useMemo, useState } from "react";

import { api } from "@/state/store";
import { usagePeriodRange, type UsagePeriod } from "@/lib/usage-trace";
import type { EngineLimitsReport } from "../../../../shared/limit-reset.ts";

export interface EngineUsageGroup {
  key: string;
  label: string;
  turns: number;
  input: number;
  output: number;
  cachedInput: number;
  costUsd: number | null;
  estimatedUsd?: number | null;
  unpriced?: number;
  billableUsd?: number | null;
}

export interface EngineUsageSummary {
  from: string;
  to: string;
  groupBy: string;
  groups: EngineUsageGroup[];
  total: EngineUsageGroup;
}

/** The driver kind behind an "engine:<kind>" group key; the label is the fallback for older servers. */
export function engineDriverKind(group: Pick<EngineUsageGroup, "key" | "label">): string {
  return group.key.startsWith("engine:") ? group.key.slice("engine:".length) : group.label;
}

export function useEngineUsage(period: UsagePeriod = "month") {
  const range = useMemo(() => usagePeriodRange(period), [period]);
  const [summary, setSummary] = useState<EngineUsageSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(() => {
    setLoading(true);
    void api<EngineUsageSummary>(
      `/api/usage?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}&groupBy=engine`,
    )
      .then((next) => { setSummary(next); setError(null); })
      .catch((cause) => setError(cause instanceof Error && cause.message ? cause.message : String(cause)))
      .finally(() => setLoading(false));
  }, [range.from, range.to]);

  useEffect(() => {
    refresh();
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  /** Whole days the period has been running so far — the burn-rate denominator. */
  const elapsedDays = useMemo(() => {
    if (!summary) return null;
    const start = Date.parse(summary.from);
    if (!Number.isFinite(start)) return null;
    return Math.max(1, Math.ceil((Date.now() - start) / 86_400_000));
  }, [summary]);

  return { summary, loading, error, refresh, elapsedDays };
}

/** Each engine's plan usage limit — the 5-hour/weekly windows engines report — from
 * GET /api/limit-resets. Admin scope: a member's read is refused and `report` stays null. */
export function useEngineLimits() {
  const [report, setReport] = useState<EngineLimitsReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(() => {
    setLoading(true);
    void api<EngineLimitsReport>("/api/limit-resets")
      .then((next) => { setReport(next); setError(null); })
      .catch((cause) => setError(cause instanceof Error && cause.message ? cause.message : String(cause)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    refresh();
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  return { report, loading, error, refresh };
}
