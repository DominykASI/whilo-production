// Usage and credits for the dots surfaces: the counted-usage ledger (GET /api/usage),
// subscription windows per provider (GET /api/plan-usage), trace drill-down
// (GET /api/usage/traces*) and the Stripe billing state (GET /api/billing/state, via src/lib/billing).
// The plan-usage row types mirror server/plan-usage.ts — keep them in step when it changes.
import type { TraceList } from "../../../shared/usage-trace.ts";
import { billingState, type BillingState } from "@/lib/billing";
import { dotsApi, invalidShape, toDotsDataError } from "./errors";

export type UsageGroupBy = "bot" | "model" | "user" | "day" | "engine" | "routine" | "department";
export const USAGE_GROUP_BYS: readonly UsageGroupBy[] = ["bot", "model", "user", "day", "engine", "routine", "department"];

export interface UsageGroup {
  key: string;
  label: string;
  turns: number;
  input: number;
  output: number;
  cachedInput: number;
  costUsd: number | null;
  estimatedUsd: number | null;
  unpriced: number;
  billableUsd: number | null;
}

export interface UsageSummary {
  groups: UsageGroup[];
  total: UsageGroup;
}

export interface UsageSummaryAnswer extends UsageSummary {
  from: string;
  to: string;
  groupBy: UsageGroupBy;
  /** Spend ceiling state; shape owned by server/spend.ts, passed through untouched. */
  budget: unknown;
  billing: { currency: string } | null;
}

export interface UsageRange {
  /** YYYY-MM-DD; the server requires both, from no later than to, at most a year apart. */
  from: string;
  to: string;
}

interface SummaryAnswer {
  from?: unknown;
  to?: unknown;
  groupBy?: unknown;
  groups?: unknown;
  total?: unknown;
  budget?: unknown;
  billing?: unknown;
}

export async function fetchUsageSummary(range: UsageRange, groupBy: UsageGroupBy = "bot"): Promise<UsageSummaryAnswer> {
  const params = new URLSearchParams({ from: range.from, to: range.to, groupBy });
  const answer = await dotsApi<SummaryAnswer>(`/api/usage?${params}`);
  if (!Array.isArray(answer?.groups) || !answer.total || typeof answer.total !== "object") throw invalidShape("usage summary");
  return answer as unknown as UsageSummaryAnswer;
}

/** The CSV export is a download, not JSON — hand the UI a same-origin path for an <a download>. */
export function usageCsvPath(range: UsageRange): string {
  const params = new URLSearchParams({ from: range.from, to: range.to });
  return `/api/usage.csv?${params}`;
}

export interface UsageTracesQuery extends UsageRange {
  offset?: number;
  limit?: number;
}

export async function fetchUsageTraces(query: UsageTracesQuery): Promise<TraceList> {
  const params = new URLSearchParams({ from: query.from, to: query.to });
  if (query.offset !== undefined) params.set("offset", String(query.offset));
  if (query.limit !== undefined) params.set("limit", String(query.limit));
  const answer = await dotsApi<TraceList>(`/api/usage/traces?${params}`);
  if (!answer || typeof answer !== "object" || !Array.isArray(answer.roots)) throw invalidShape("usage traces");
  return answer;
}

/* Plan windows — mirrors of server/plan-usage.ts wire types. */

export interface PlanWindow {
  available: boolean;
  remainingPercent: number | null;
  usedPercent: number | null;
  resetsAt: string | null;
}

export interface PlanSpend {
  usedMinor: number;
  limitMinor: number;
  currency: string;
  exponent: number;
}

export interface PlanExtra {
  label: string;
  remainingPercent: number;
  usedPercent: number;
  resetsAt: string | null;
  spend?: PlanSpend;
}

export interface PlanModelUsage {
  name: string;
  windows: PlanExtra[];
}

export interface PlanProvider {
  id: string;
  name: string;
  driver: string;
  plan: string | null;
  ok: boolean;
  error: string | null;
  fiveHour: PlanWindow;
  weekly: PlanWindow;
  extra: PlanExtra[];
  models?: PlanModelUsage[];
}

export interface PlanUsageReport {
  fetchedAt: string;
  providers: PlanProvider[];
}

interface PlanUsageAnswer {
  fetchedAt?: unknown;
  providers?: unknown;
}

export async function fetchPlanUsage(refresh = false): Promise<PlanUsageReport> {
  const answer = await dotsApi<PlanUsageAnswer>(refresh ? "/api/plan-usage?refresh=1" : "/api/plan-usage");
  if (!answer || typeof answer.fetchedAt !== "string" || !Array.isArray(answer.providers)) throw invalidShape("plan usage");
  return answer as PlanUsageReport;
}

/** The buyer's credits/subscription/cloud-hours state. `enabled: false` means this install has no
 * Stripe key — the UI falls back to the existing cloud-add flow rather than an error. */
export async function fetchCredits(): Promise<BillingState> {
  try {
    return await billingState();
  } catch (error) {
    throw toDotsDataError(error);
  }
}
