import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, X } from "lucide-react";
import { CLOUD_PLAN_URL } from "@/lib/app-links";
import { closeCloudQuotaOffer, cloudQuotaReason, useCloudQuotaOfferOpen, type CloudQuotaStatus } from "@/lib/cloud-quota-offer";
import { intlLocale, t } from "@/lib/i18n";
import { api, useStore } from "@/state/store";
import { MausAvatar } from "./Avatar";
import { useCloudPlanSnapshot } from "./CloudTrialNotice";
import { NoteLine, UpgradeButton, usageBridge, useUpgrade } from "./CloudUsageMeter";
import { LinkButton, NotNowButton, PRIMARY_BUTTON } from "./NoticeCard";

const POPUP = "[data-cloud-quota-popup]";
const TITLE = "cloud-quota-title";
const BODY = "cloud-quota-body";
/** Above every dialog a person can press a computer button in, and the upgrade's confirmation with it. */
const LAYER = "z-[80]";

export function CloudQuotaPopup() {
  return useCloudQuotaOfferOpen() ? <CloudQuotaDialog onClose={closeCloudQuotaOffer} /> : null;
}

function quotaBody(status: CloudQuotaStatus | null): string {
  const reason = cloudQuotaReason(status);
  if (reason === "hours" && status?.allowance) {
    const date = new Date(status.resetsAt).toLocaleDateString(intlLocale(), { day: "numeric", month: "long" });
    return t("cloudQuota.hours", { hours: String(status.allowance.hoursPerMonth), date });
  }
  if (reason === "awake" && status?.allowance && status.awake !== null) {
    return t("cloudQuota.awake", { awake: status.awake, count: status.allowance.concurrent });
  }
  return t("cloudQuota.generic");
}

function CloudQuotaDialog({ onClose }: { onClose: () => void }) {
  const { state } = useStore();
  const bridge = usageBridge(state.config?.cloudHome === true);
  const plan = useCloudPlanSnapshot(bridge);
  const usage = plan?.status === "paid" ? plan.usage ?? null : null;
  const [quota, setQuota] = useState<CloudQuotaStatus | null>(null);
  const [planFailed, setPlanFailed] = useState(false);
  const upgrade = useUpgrade(bridge, usage, "app_usage");
  const confirming = upgrade.confirming;

  useEffect(() => {
    let active = true;
    void api<{ cloudQuota?: CloudQuotaStatus | null }>("/api/computers/usage")
      .then((answer) => { if (active) setQuota(answer?.cloudQuota ?? null); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    document.querySelector<HTMLElement>(`${POPUP} button`)?.focus();
  }, [plan === null, Boolean(usage)]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const root = document.querySelector<HTMLElement>(POPUP);
      if (!root) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      event.preventDefault();
      event.stopPropagation();
      const controls = [...root.querySelectorAll<HTMLButtonElement>("button")].filter((button) => !button.disabled);
      const at = controls.indexOf(document.activeElement as HTMLButtonElement), step = event.shiftKey ? -1 : 1;
      controls[at === -1 ? (step > 0 ? 0 : controls.length - 1) : (at + step + controls.length) % controls.length]?.focus();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  return createPortal(<>
    {!confirming && (
      <div className={`ui-scrim fixed inset-0 flex items-center justify-center p-4 motion-reduce:animate-none ${LAYER}`}>
        <div role="dialog" aria-modal="true" aria-labelledby={TITLE} aria-describedby={BODY} data-cloud-quota-popup=""
          className="ui-modal animate-pop-in relative flex w-[min(380px,calc(100vw-32px))] flex-col items-center border-0 px-6 pb-3 pt-8 text-center text-ink motion-reduce:animate-none">
          <div aria-hidden="true"><MausAvatar color="chrome" size={52} state="idle" animated={false} /></div>
          <h2 id={TITLE} className="mt-5 text-[19px] font-semibold leading-6 tracking-[-0.012em] [text-wrap:balance]">{t("cloudQuota.title")}</h2>
          <p id={BODY} className="mt-1.5 text-[14px] leading-5 text-ink-secondary [text-wrap:pretty]">{quotaBody(quota)}</p>
          {usage ? (
            <div className="mt-5 w-full">
              <UpgradeButton usage={usage} upgrade={{ busy: upgrade.busy, note: upgrade.note, onUpgrade: upgrade.start }} className="w-full justify-center" />
            </div>
          ) : !bridge ? (
            <div className="mt-5 w-full [&>div]:w-full"><LinkButton url={CLOUD_PLAN_URL} label={t("cloudQuota.openPlan")} className={`${PRIMARY_BUTTON} w-full justify-center`} /></div>
          ) : plan !== null ? (
            <button type="button" className={`${PRIMARY_BUTTON} mt-5 w-full justify-center`} onClick={() => { setPlanFailed(false); void bridge.manage().then(onClose, () => setPlanFailed(true)); }}>
              {t("cloudQuota.openPlan")}<ArrowUpRight size={14} aria-hidden="true" />
            </button>
          ) : null}
          {planFailed && <p role="alert" className="mt-2 text-[12px] text-danger">{t("notice.openFailed")}</p>}
          {upgrade.note && <div className="mt-2"><NoteLine note={upgrade.note} /></div>}
          <div className="mt-1"><NotNowButton onClick={onClose} /></div>
          <button type="button" onClick={onClose} aria-label={t("common.close")} className="ui-icon-button absolute end-3 top-3"><X size={16} /></button>
        </div>
      </div>
    )}
    {upgrade.dialog}
  </>, document.body);
}
