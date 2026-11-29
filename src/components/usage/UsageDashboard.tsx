import type { ReactNode } from "react";
import { Loader2, RefreshCw } from "lucide-react";

import { t, intlLocale } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { usd, cloudCreditLine } from "@/lib/cloud-plan";
import { CLOUD_PLAN_URL, withSource } from "@/lib/app-links";
import type { LocaleKey } from "@/locales";
import { LinkButton } from "../NoticeCard";
import { MeterRow, NoteLine, UpgradeButton, useUpgrade } from "../CloudUsageMeter";
import { useUsageDashboard, type UsageDashboardData } from "./use-usage-dashboard";
import { compactAmount } from "./usage-format";
import type { CloudHours } from "./usage-format";

const BAR: Record<string, string> = { ok: "bg-accent", near: "bg-warning", full: "bg-danger" };
const AMOUNT: Record<string, string> = { ok: "text-ink-secondary", near: "text-warning", full: "text-danger" };

function resetLabel(resetsAt: string | null): string | null {
  if (!resetsAt) return null;
  const at = Date.parse(resetsAt);
  if (!Number.isFinite(at)) return null;
  return new Date(at).toLocaleDateString(intlLocale(), { day: "numeric", month: "long", timeZone: "UTC" });
}

function CloudHoursBlock({ hours }: { hours: CloudHours }) {
  const when = resetLabel(hours.resetsAt);
  return (
    <div>
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 text-[13px]">
        <span className="min-w-0 text-ink">{t("us.cloud.title")}</span>
        <span className={cn("ms-auto shrink-0 tabular-nums", AMOUNT[hours.band])}>
          {t("usageMeter.amount.hours", { used: compactAmount(hours.used), max: String(hours.max) })}
        </span>
      </div>
      <div role="progressbar" aria-label={t("us.cloud.title")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={hours.percent}
        className="h-2 w-full overflow-hidden rounded-full bg-inset">
        <div className={cn("h-full rounded-full", BAR[hours.band])} style={{ width: `${Math.max(hours.percent, hours.used > 0 ? 2 : 0)}%` }} />
      </div>
      <p className="mt-1.5 text-[12px] text-ink-secondary">
        {when && t("us.cloud.resets", { date: when })}
        {hours.awake !== null && hours.awake > 0 && ` · ${t("us.cloud.awake", { count: hours.awake })}`}
      </p>
      {hours.counted && <p className="mt-0.5 text-[12px] text-ink-tertiary">{t("us.cloud.note")}</p>}
    </div>
  );
}

function AlarmBlock({ data, upgradeBusy, onUpgrade, upgradeNote }: {
  data: UsageDashboardData;
  upgradeBusy: "preview" | "change" | null;
  onUpgrade: () => void;
  upgradeNote: ReactNode;
}) {
  if (!data.anyNear && !data.anyFull) return null;
  const titleKey: LocaleKey = data.anyFull ? "us.alarm.full" : "us.alarm.near";
  return (
    <div className={cn("rounded-xl border px-3.5 py-3", data.anyFull ? "border-danger/40 bg-danger/5" : "border-warning/40 bg-warning/5")}>
      <p className={cn("text-[13px] font-medium", data.anyFull ? "text-danger" : "text-warning")}>{t(titleKey)}</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        {data.usage ? (
          <UpgradeButton usage={data.usage} upgrade={{ busy: upgradeBusy, note: null, onUpgrade }} />
        ) : (
          <LinkButton url={withSource(CLOUD_PLAN_URL, "app_usage")} label={t("us.cta.manage")} />
        )}
      </div>
      {upgradeNote}
    </div>
  );
}

/** The "what am I using / what's my limit" surface: plan, AI credit, included-use meters and the home's
 * counted cloud-desktop hours, with an upgrade call to action at the plan's limits. */
export function UsageDashboard() {
  const data = useUsageDashboard();
  const upgrade = useUpgrade(data.bridge, data.usage, "app_usage");
  const meters = (data.usage?.meters ?? []).filter((meter) => meter.kind !== "computerHours" || !data.cloudHours);

  return (
    <section className="rounded-2xl border border-hairline/50 bg-card p-5" aria-label={t("us.title")} data-usage-dashboard>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-medium text-ink">{t("us.title")}</h2>
          <p className="mt-0.5 text-[13px] text-ink-secondary">{t("us.subtitle")}</p>
        </div>
        <button type="button" onClick={data.refresh} disabled={data.loading}
          aria-label={t("us.refresh")} title={t("us.refresh")}
          className="rounded-md p-2 text-ink-secondary hover:bg-control hover:text-ink disabled:opacity-50">
          {data.loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
        </button>
      </div>

      {data.error && <p role="alert" className="mb-3 text-[13px] text-danger">{data.error}</p>}

      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-[13px] font-medium text-ink">{t("us.plan.yours")}</span>
          <span className="text-[13px] text-ink">{data.planLabel ?? t("us.plan.unknown")}</span>
          {data.tokenValueUsd != null && data.tokenValueUsd > 0 && (
            <span className="text-[12px] text-ink-secondary">{t("us.plan.tokenValue", { value: usd(data.tokenValueUsd) })}</span>
          )}
        </div>

        {data.credit && (
          <div>
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 text-[13px]">
              <span className="text-ink">{t("us.credit.title")}</span>
              <span className="ms-auto tabular-nums text-ink-secondary">{cloudCreditLine(data.credit)}</span>
            </div>
            <div role="progressbar" aria-label={t("us.credit.title")} aria-valuemin={0} aria-valuemax={100}
              aria-valuenow={Math.round((data.credit.remainingUsd / data.credit.grantedUsd) * 100)}
              className="h-1.5 w-full overflow-hidden rounded-full bg-inset">
              <div className="h-full rounded-full bg-accent"
                style={{ width: `${(data.credit.remainingUsd / data.credit.grantedUsd) * 100}%` }} />
            </div>
          </div>
        )}

        {data.cloudHours && <CloudHoursBlock hours={data.cloudHours} />}

        <div>
          <div className="mb-1 text-[13px] font-medium text-ink">{t("us.meters.title")}</div>
          {meters.length ? (
            <div className="divide-y divide-hairline/30">
              {meters.map((meter) => <MeterRow key={meter.kind} meter={meter} />)}
            </div>
          ) : (
            <p className="text-[13px] text-ink-secondary">{t(data.usage ? "us.meters.empty" : "us.plan.none")}</p>
          )}
        </div>

        <AlarmBlock data={data} upgradeBusy={upgrade.busy} onUpgrade={upgrade.start}
          upgradeNote={<NoteLine note={upgrade.note} />} />
      </div>
      {upgrade.dialog}
    </section>
  );
}
