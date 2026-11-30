// Per-engine plan limits for the dots Providers page: the 5-hour and weekly windows each engine
// reports (GET /api/limit-resets), how full they are, when they reset and whether work is blocked.
// Admin scope — a refused read renders nothing rather than an error wall.
import { Loader2, RefreshCw } from "lucide-react";

import { InstanceProviderMark } from "@/components/ProviderIcons";
import { cn } from "@/lib/cn";
import { t, intlLocale } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";
import { useStore, type InstanceInfo } from "@/state/store";
import type { EngineLimit, LimitWindowUsage } from "../../../../shared/limit-reset.ts";
import { useEngineLimits } from "../usage/engine-usage";

/** limit.driver is the plan-usage driver's short name; provider marks key on driverKind. */
const DRIVER_MARK: Record<EngineLimit["driver"], string> = {
  claude: "claudeAgent",
  codex: "codex",
  grok: "grok",
  opencode: "opencodeGo",
};

const WINDOW_LABEL: Record<LimitWindowUsage["window"], LocaleKey> = {
  "5-hour": "dots.pv.limit.window.5-hour",
  weekly: "dots.pv.limit.window.weekly",
  other: "dots.pv.limit.window.other",
};

function limitInstance(instances: readonly InstanceInfo[], limit: EngineLimit): InstanceInfo | undefined {
  return instances.find((instance) => instance.instanceId === limit.engine)
    ?? instances.find((instance) => instance.driverKind === DRIVER_MARK[limit.driver]);
}

function resetText(resetsAt: number | null): string {
  if (resetsAt === null) return t("dots.pv.limits.resetUnknown");
  try {
    return new Date(resetsAt).toLocaleString(intlLocale(), {
      month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
    });
  } catch {
    return new Date(resetsAt).toISOString();
  }
}

function percentTone(percent: number, blocked: boolean): string {
  if (blocked || percent >= 100) return "bg-danger";
  if (percent >= 90) return "bg-warning";
  return "bg-accent";
}

function LimitWindowRow({ window }: { window: { window: LimitWindowUsage["window"]; usedPercent: number | null; resetsAt: number | null } }) {
  const percent = window.usedPercent === null ? null : Math.max(0, Math.min(100, window.usedPercent));
  return (
    <li className="flex items-center gap-3 text-[12px]">
      <span className="w-16 shrink-0 text-ink-secondary">{t(WINDOW_LABEL[window.window])}</span>
      <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-inset" role="img"
        aria-label={percent === null ? t(WINDOW_LABEL[window.window]) : `${t(WINDOW_LABEL[window.window])} ${Math.round(percent)}%`}>
        {percent !== null && (
          <span className={cn("block h-full rounded-full", percentTone(percent, false))}
            style={{ width: `${Math.max(percent, percent > 0 ? 2 : 0)}%` }} />
        )}
      </span>
      <span className="w-10 shrink-0 text-right tabular-nums text-ink-secondary">{percent === null ? "—" : `${Math.round(percent)}%`}</span>
      <span className="w-32 shrink-0 truncate text-ink-tertiary">{t("dots.pv.limits.resets", { date: resetText(window.resetsAt) })}</span>
    </li>
  );
}

export function ProviderLimits() {
  const limits = useEngineLimits();
  const { state } = useStore();
  const engines = limits.report?.engines ?? [];

  // A refused read (non-admin scope) or an empty report has nothing honest to show.
  if (limits.error || (!limits.loading && engines.length === 0)) return null;

  return (
    <section className="rounded-2xl border border-hairline/50 bg-card p-5" aria-label={t("dots.pv.limits.title")} data-dots-provider-limits>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-[15px] font-medium text-ink">{t("dots.pv.limits.title")}</h2>
          <p className="mt-0.5 text-[12px] text-ink-secondary">{t("dots.pv.limits.subtitle")}</p>
        </div>
        <button type="button" onClick={limits.refresh} disabled={limits.loading}
          aria-label={t("us.refresh")} title={t("us.refresh")}
          className="rounded-md p-2 text-ink-secondary hover:bg-control hover:text-ink disabled:opacity-50">
          {limits.loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
        </button>
      </div>

      {limits.loading && !limits.report ? (
        <p className="flex items-center gap-2 py-3 text-[13px] text-ink-secondary"><Loader2 size={14} className="animate-spin" />{t("dots.us.providers.loading")}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {engines.map((limit) => {
            const instance = limitInstance(state.instances, limit);
            const driverKind = instance?.driverKind ?? DRIVER_MARK[limit.driver];
            const windows = limit.windows?.length ? limit.windows : (limit.window
              ? [{ window: limit.window, usedPercent: limit.usedPercent, resetsAt: limit.resetsAt }] : []);
            return (
              <li key={limit.engine} className="rounded-xl border border-hairline/30 bg-inset/40 px-3.5 py-3">
                <div className="flex items-center gap-2.5">
                  <InstanceProviderMark instance={{ driverKind, icon: instance?.icon }} size={18} />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">{limit.name}</span>
                  {limit.blocked && (
                    <span className="shrink-0 rounded-full bg-danger/12 px-2 py-0.5 text-[11px] font-medium text-danger">
                      {t("dots.pv.limits.blocked")}
                    </span>
                  )}
                  {!limit.blocked && limit.usedPercent !== null && limit.usedPercent >= 90 && (
                    <span className="shrink-0 rounded-full bg-warning/12 px-2 py-0.5 text-[11px] font-medium text-warning">
                      {t("dots.pv.limits.near")}
                    </span>
                  )}
                </div>
                {windows.length > 0 ? (
                  <ul className="mt-2.5 flex flex-col gap-1.5">
                    {windows.map((window) => <LimitWindowRow key={window.window} window={window} />)}
                  </ul>
                ) : (
                  <p className="mt-2 text-[12px] text-ink-tertiary">{t("dots.pv.limits.noWindows")}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
