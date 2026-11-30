// Per-provider usage for the dots surfaces: a ring per engine (share of the period's tokens) and a
// compact row list. Both read the same /api/usage?groupBy=engine summary; names and marks resolve
// through the connected instances so a provider shows the account it actually runs on.
import { useMemo } from "react";
import { Loader2, RefreshCw } from "lucide-react";

import { InstanceProviderMark } from "@/components/ProviderIcons";
import { providerNameFor } from "@/components/EngineLibrary";
import { cn } from "@/lib/cn";
import { t, intlLocale } from "@/lib/i18n";
import { formatTokens, headlineTokens, hasFiniteCost } from "@/lib/usage";
import { formatCost, type UsagePeriod } from "@/lib/usage-trace";
import { useStore, type InstanceInfo } from "@/state/store";
import { engineDriverKind, useEngineUsage, type EngineUsageGroup } from "./engine-usage";

function groupTokens(group: EngineUsageGroup): number {
  return headlineTokens({
    input: group.input,
    output: group.output,
    cachedInput: group.cachedInput,
    costUsd: group.costUsd,
    turns: group.turns,
  });
}

/** First connected instance per driver kind: its icon and account decorate the provider's row. */
function useProviderIndex(): Map<string, InstanceInfo> {
  const { state } = useStore();
  return useMemo(() => {
    const index = new Map<string, InstanceInfo>();
    for (const instance of state.instances) {
      if (!index.has(instance.driverKind)) index.set(instance.driverKind, instance);
    }
    return index;
  }, [state.instances]);
}

function providerName(driverKind: string, instance: InstanceInfo | undefined): string {
  return instance?.displayName ?? providerNameFor(driverKind);
}

function providerDetail(instance: InstanceInfo | undefined, driverKind: string): string | undefined {
  const email = instance?.snapshot.authenticated === true ? instance.snapshot.account?.email : undefined;
  if (email) return email;
  const vendor = providerNameFor(driverKind);
  return instance?.displayName && instance.displayName !== vendor ? instance.displayName : undefined;
}

/** Plan resets arrive as epoch ms from the Cloud usage snapshot and as an ISO string from the
 * home's quota read; both land here. */
function resetLabel(resetsAt: string | number | null | undefined): string | null {
  if (resetsAt === null || resetsAt === undefined || resetsAt === "") return null;
  const at = typeof resetsAt === "number" ? resetsAt : Date.parse(resetsAt);
  if (!Number.isFinite(at)) return null;
  return new Date(at).toLocaleDateString(intlLocale(), { day: "numeric", month: "long", timeZone: "UTC" });
}

/** Share-of-tokens ring with the provider mark in the middle. */
function UsageRing({ share, driverKind, instance }: { share: number; driverKind: string; instance?: InstanceInfo }) {
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const filled = Math.min(1, Math.max(0, share));
  return (
    <span className="relative inline-flex size-14 shrink-0 items-center justify-center" aria-hidden="true">
      <svg viewBox="0 0 40 40" className="size-14 -rotate-90">
        <circle cx="20" cy="20" r={radius} fill="none" strokeWidth="4" stroke="currentColor" className="text-control" />
        <circle cx="20" cy="20" r={radius} fill="none" strokeWidth="4" stroke="currentColor" strokeLinecap="round"
          className="text-accent" strokeDasharray={`${Math.max(filled, 0.015) * circumference} ${circumference}`} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center">
        <InstanceProviderMark instance={{ driverKind, icon: instance?.icon }} size={22} />
      </span>
    </span>
  );
}

function BurnLine({ tokens, days }: { tokens: number; days: number | null }) {
  if (days === null || days <= 0) return null;
  return <span className="tabular-nums">{t("dots.us.providers.perDay", { tokens: formatTokens(tokens / days) })}</span>;
}

export interface ProviderUsageRingsProps {
  period?: UsagePeriod;
  /** The plan's reset date, when the caller already read it (the usage dashboard's snapshot). */
  resetsAt?: string | number | null;
}

/** One ring per provider: its share of the period's tokens, with turns, cost and burn rate. */
export function ProviderUsageRings({ period = "month", resetsAt }: ProviderUsageRingsProps) {
  const usage = useEngineUsage(period);
  const index = useProviderIndex();
  const groups = usage.summary?.groups ?? [];
  const totalTokens = usage.summary ? groupTokens(usage.summary.total) : 0;
  const reset = resetLabel(resetsAt);

  return (
    <section className="rounded-2xl border border-hairline/50 bg-card p-5" aria-label={t("dots.us.providers.title")} data-dots-provider-usage>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-medium text-ink">{t("dots.us.providers.title")}</h2>
          <p className="mt-0.5 text-[13px] text-ink-secondary">{t("dots.us.providers.subtitle")}</p>
        </div>
        <div className="flex items-center gap-3">
          {reset && <span className="text-[12px] text-ink-secondary">{t("dots.us.resets", { date: reset })}</span>}
          <button type="button" onClick={usage.refresh} disabled={usage.loading}
            aria-label={t("us.refresh")} title={t("us.refresh")}
            className="rounded-md p-2 text-ink-secondary hover:bg-control hover:text-ink disabled:opacity-50">
            {usage.loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
          </button>
        </div>
      </div>

      {usage.error && <p role="alert" className="mb-3 text-[13px] text-danger">{usage.error}</p>}

      {usage.loading && !usage.summary ? (
        <p className="flex items-center gap-2 py-6 text-[13px] text-ink-secondary"><Loader2 size={14} className="animate-spin" />{t("dots.us.providers.loading")}</p>
      ) : groups.length === 0 ? (
        <p className="py-4 text-[13px] text-ink-secondary">{t("dots.us.providers.empty")}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {groups.map((group) => {
            const driverKind = engineDriverKind(group);
            const instance = index.get(driverKind);
            const tokens = groupTokens(group);
            const share = totalTokens > 0 ? tokens / totalTokens : 0;
            const cost = hasFiniteCost(group.costUsd) ? group.costUsd : null;
            return (
              <li key={group.key} className="flex items-center gap-3 rounded-xl border border-hairline/30 bg-inset/40 p-3.5">
                <UsageRing share={share} driverKind={driverKind} instance={instance} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-medium text-ink" title={providerDetail(instance, driverKind)}>
                    {providerName(driverKind, instance)}
                  </div>
                  <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                    <span className="text-[13px] tabular-nums text-ink">{formatTokens(tokens)}</span>
                    <span className="text-[11px] text-ink-tertiary">{t("dots.us.providers.share", { percent: String(Math.round(share * 100)) })}</span>
                    {cost !== null && cost > 0 && <span className="text-[11px] tabular-nums text-ink-tertiary">{formatCost(cost)}</span>}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-ink-tertiary">
                    <span>{t("dots.us.providers.turns", { count: String(group.turns) })}</span>
                    <BurnLine tokens={tokens} days={usage.elapsedDays} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** The instance facts that read as a provider's limits and status: trial credit, org policy,
 * access kind and billing mode. Only what the snapshot actually reports. */
export function providerMetaChips(instance: InstanceInfo | undefined): string[] {
  if (!instance) return [];
  const chips: string[] = [];
  if (instance.trialCredit) chips.push(t(`dots.pv.trial.${instance.trialCredit}`));
  if (instance.policy) chips.push(t("dots.pv.managed", { organization: instance.policy.organizationName }));
  if (instance.access === "subscription" || instance.access === "api" || instance.access === "custom") {
    chips.push(t(`dots.pv.access.${instance.access}`));
  }
  if (instance.snapshot.billing === "metered" || instance.snapshot.billing === "subscription") {
    chips.push(t(`dots.pv.billing.${instance.snapshot.billing}`));
  }
  return chips;
}

/** Compact per-provider rows for the providers page: share bar, tokens, turns, cost and burn. */
export function ProviderUsageList({ className, showMeta = false }: { className?: string; showMeta?: boolean }) {
  const usage = useEngineUsage("month");
  const index = useProviderIndex();
  const groups = usage.summary?.groups ?? [];
  const totalTokens = usage.summary ? groupTokens(usage.summary.total) : 0;

  return (
    <div className={cn("flex flex-col gap-2", className)} data-dots-provider-usage-list>
      {usage.loading && !usage.summary ? (
        <p className="flex items-center gap-2 py-3 text-[13px] text-ink-secondary"><Loader2 size={14} className="animate-spin" />{t("dots.us.providers.loading")}</p>
      ) : groups.length === 0 ? (
        <p className="py-3 text-[13px] text-ink-secondary">{t("dots.us.providers.empty")}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {groups.map((group) => {
            const driverKind = engineDriverKind(group);
            const instance = index.get(driverKind);
            const tokens = groupTokens(group);
            const share = totalTokens > 0 ? tokens / totalTokens : 0;
            const cost = hasFiniteCost(group.costUsd) ? group.costUsd : null;
            return (
              <li key={group.key} className="grid grid-cols-[auto_minmax(0,10rem)_1fr_auto] items-center gap-3 rounded-lg px-2 py-2 hover:bg-raised/40">
                <InstanceProviderMark instance={{ driverKind, icon: instance?.icon }} size={18} />
                <span className="min-w-0">
                  <span className="block truncate text-[13px] text-ink">{providerName(driverKind, instance)}</span>
                  <span className="block truncate text-[11px] text-ink-tertiary">{providerDetail(instance, driverKind) ?? providerNameFor(driverKind)}</span>
                  {showMeta && providerMetaChips(instance).length > 0 && (
                    <span className="mt-0.5 flex flex-wrap gap-1">
                      {providerMetaChips(instance).map((chip) => (
                        <span key={chip} className="rounded-full bg-control px-1.5 py-px text-[10px] font-medium text-ink-secondary">{chip}</span>
                      ))}
                    </span>
                  )}
                </span>
                <span className="h-1.5 overflow-hidden rounded-full bg-inset" role="img"
                  aria-label={t("dots.us.providers.share", { percent: String(Math.round(share * 100)) })}>
                  <span className="block h-full rounded-full bg-accent/70" style={{ width: `${Math.max(share * 100, tokens > 0 ? 2 : 0)}%` }} />
                </span>
                <span className="flex min-w-[7rem] flex-col items-end gap-0.5 text-[12px] tabular-nums">
                  <span className="text-ink">{formatTokens(tokens)}{cost !== null && cost > 0 ? ` · ${formatCost(cost)}` : ""}</span>
                  <span className="text-ink-tertiary">
                    {t("dots.us.providers.turns", { count: String(group.turns) })}
                    {usage.elapsedDays ? ` · ${t("dots.us.providers.perDay", { tokens: formatTokens(tokens / usage.elapsedDays) })}` : ""}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {usage.error && <p role="alert" className="text-[12px] text-danger">{usage.error}</p>}
    </div>
  );
}
