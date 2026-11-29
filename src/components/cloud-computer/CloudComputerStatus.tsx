import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";

import type { CloudBackend } from "../../../shared/wire";
import { CLOUD_PLAN_URL } from "@/lib/app-links";
import type { CloudQuotaStatus } from "@/lib/cloud-quota-offer";
import { cn } from "@/lib/cn";
import { activeLocale, t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";
import { api, useStore } from "@/state/store";
import { MeterBar, NoteLine, UpgradeButton, usageBridge, useUpgrade, type UpgradeUi } from "../CloudUsageMeter";
import { useCloudPlanSnapshot } from "../CloudTrialNotice";
import { LinkButton, PRIMARY_BUTTON } from "../NoticeCard";
import { cloudComputerSpec } from "./cloud-computer-specs";

/** Why the cloud desktop is awake right now, as the panel can prove it. */
export type CloudAwakeReason = "watching" | "routine" | "turn" | "starting";

const REASON_KEY: Record<CloudAwakeReason, LocaleKey> = {
  watching: "cc.awake.watching",
  routine: "cc.awake.routine",
  turn: "cc.awake.turn",
  starting: "cc.awake.starting",
};

const shortDate = (iso: string) =>
  new Intl.DateTimeFormat(activeLocale(), { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(iso));

function formatHours(minutes: number): string {
  const hours = minutes / 60;
  return new Intl.NumberFormat(activeLocale(), { maximumFractionDigits: 1 }).format(hours);
}

/** The cloud desktop's plan-sized specs and this month's counted awake time,
 * under the screen in the computer panel. Everything shown comes from the
 * server's own answers: `/api/computers/usage` `cloudQuota` (the same count the
 * quota gate enforces) and the plan snapshot's tier. Renders nothing when
 * neither is readable. */
export function CloudComputerStatus({
  backend,
  reason,
  routineName,
  className,
}: {
  backend: CloudBackend;
  reason: CloudAwakeReason | null;
  routineName?: string;
  className?: string;
}) {
  const { state } = useStore();
  const [quota, setQuota] = useState<CloudQuotaStatus | null>(null);
  const [quotaFailed, setQuotaFailed] = useState(false);
  const bridge = usageBridge(state.config?.cloudHome === true);
  const plan = useCloudPlanSnapshot(bridge);
  const usage = plan?.status === "paid" ? plan.usage ?? null : null;
  const upgrade = useUpgrade(bridge, usage, "app_usage");

  useEffect(() => {
    // A VPS is the person's own server: no plan sizes it and the Cloud's awake-time
    // count does not cover it.
    if (backend === "vps") return;
    let active = true;
    void api<{ cloudQuota?: CloudQuotaStatus | null }>("/api/computers/usage")
      .then((answer) => { if (active) setQuota(answer?.cloudQuota ?? null); })
      .catch(() => { if (active) setQuotaFailed(true); });
    return () => { active = false; };
  }, [backend]);

  const tier = quota?.tier ?? usage?.tier ?? null;
  const spec = cloudComputerSpec(backend, tier);
  const allowance = quota?.allowance ?? null;
  const usedMinutes = quota?.usedMinutes ?? 0;
  const quotaFull = allowance !== null && usedMinutes >= allowance.hoursPerMonth * 60;
  const upgradeUi: UpgradeUi = { busy: upgrade.busy, note: upgrade.note, onUpgrade: upgrade.start };

  if (backend === "vps") return null;
  if (!spec && !allowance && !reason && !quotaFailed) return null;

  return (
    <section aria-label={t("cc.title")} className={cn("mt-3 rounded-xl bg-card px-3 py-2.5", className)} data-cloud-computer-status="">
      {spec && (
        <div className="text-[12px] leading-5 text-ink-secondary">
          {t("cc.specs", { cpus: spec.cpus, memory: spec.memoryGb, storage: spec.storageGb })}
        </div>
      )}
      {reason && (
        <div className="mt-0.5 text-[12px] leading-5 text-ink-secondary">
          {reason === "routine" && routineName
            ? t("cc.awake.routineNamed", { name: routineName })
            : t(REASON_KEY[reason])}
        </div>
      )}
      {allowance && quota && (
        <div className="mt-1.5">
          <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 text-[12px]">
            <span className="min-w-0 text-ink">{t("cc.awake.label")}</span>
            <span className={cn("ms-auto shrink-0 tabular-nums", quotaFull ? "text-danger" : "text-ink-secondary")}>
              {t("cc.awake.amounts", { used: formatHours(usedMinutes), total: formatHours(allowance.hoursPerMonth * 60) })}
            </span>
          </div>
          <MeterBar
            meter={{ kind: "computerHours", used: usedMinutes / 60, max: allowance.hoursPerMonth, ...(quotaFull ? { usedUp: true as const } : {}) }}
            label={t("cc.awake.label")}
            compact
          />
          <div className="mt-1 text-[11px] leading-4 text-ink-secondary">
            {t("usageMeter.resets", { date: shortDate(quota.resetsAt) })}
          </div>
          {quotaFull && (
            <div className="mt-2">
              <p className="text-[12px] leading-relaxed text-ink">{t("cc.quota.full", { date: shortDate(quota.resetsAt) })}</p>
              <div className="mt-2 flex items-center gap-2">
                {usage ? (
                  <UpgradeButton usage={usage} upgrade={upgradeUi} className="min-w-0 flex-1 justify-center" />
                ) : bridge ? (
                  <button
                    type="button"
                    onClick={() => { void bridge.manage().catch(() => {}); }}
                    className={cn(PRIMARY_BUTTON, "min-w-0 flex-1 justify-center")}
                  >
                    {t("cloudQuota.openPlan")}<ArrowUpRight size={14} aria-hidden="true" />
                  </button>
                ) : (
                  <LinkButton url={CLOUD_PLAN_URL} label={t("cloudQuota.openPlan")} className={cn(PRIMARY_BUTTON, "min-w-0 flex-1 justify-center")} />
                )}
              </div>
              {upgrade.note && <div className="mt-2"><NoteLine note={upgrade.note} /></div>}
            </div>
          )}
        </div>
      )}
      {quotaFailed && !quota && (
        <div className="text-[12px] leading-5 text-ink-secondary">{t("cc.quota.unreadable")}</div>
      )}
      {upgrade.dialog}
    </section>
  );
}
