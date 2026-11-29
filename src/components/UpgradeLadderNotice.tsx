import { ArrowUpRight, Gauge, Loader2 } from "lucide-react";
import type { CloudUsage } from "../../electron/cloud-home.mjs";
import { useStore } from "@/state/store";
import { t } from "@/lib/i18n";
import { ladderHeadline, ladderBody, type SeatPromptView, type UpgradeLadderView } from "@/lib/upgrade-ladder";
import { useUpgrade, NoteLine, usageBridge } from "./CloudUsageMeter";

export function UpgradeLadderNotice({ usage, view }: { usage: CloudUsage | null; view: UpgradeLadderView | SeatPromptView }) {
  const { state, dispatch } = useStore();
  const bridge = usageBridge(state.config?.cloudHome === true);
  const upgrade = useUpgrade(bridge, usage, "app_settings");
  const next = view.next;
  return (
    <div data-upgrade-ladder={view.reason} className="rounded-xl border border-hairline/50 bg-card p-3 text-ink">
      <div className="flex items-start gap-2">
        <Gauge size={16} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium">{ladderHeadline(view as any)}</p>
          <p className="mt-0.5 text-[12px] text-ink-secondary">{ladderBody(view as any)}</p>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {next && view.path !== "top" && (
          <button type="button" className="ui-button ui-button-primary gap-1.5" disabled={upgrade.busy !== null} onClick={() => upgrade.start(next.tier)}>
            {upgrade.busy === "preview" && <Loader2 size={13} className="animate-spin" aria-hidden="true" />}
            {t("usageMeter.upgradeToShort", { plan: next.label })}
            {view.path === "browser" && <ArrowUpRight size={13} aria-hidden="true" />}
          </button>
        )}
        <button type="button" className="ui-button" onClick={() => dispatch({ type: "toggleAppSettings", open: true, section: "general" })}>
          {t("usageMeter.card.seeAll")}
        </button>
      </div>
      {upgrade.note && <div className="mt-2"><NoteLine note={upgrade.note} /></div>}
      {upgrade.dialog}
    </div>
  );
}
