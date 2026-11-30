// The dots Providers surface: every connected engine with its status and per-provider usage, the
// shared engine settings (sign-in, keys, accounts, add/remove) and entry points into the decision
// and company model settings. All management stays in the existing settings components.
import { useMemo } from "react";

import { AdminOnly } from "@/components/AdminOnly";
import { EnginesSettings } from "@/components/EnginesSettings";
import { engineReady } from "@/components/EngineLibrary";
import { t } from "@/lib/i18n";
import { useStore, type AppSettingsSection } from "@/state/store";
import { ProviderLimits } from "./ProviderLimits";
import { ProviderUsageList } from "../usage/ProviderUsage";

export function ProvidersPage() {
  const { state, dispatch } = useStore();
  const openSettings = (section: AppSettingsSection) =>
    dispatch({ type: "toggleAppSettings", open: true, section });

  const counts = useMemo(() => {
    const ready = state.instances.filter(engineReady).length;
    return { ready, total: state.instances.length };
  }, [state.instances]);

  return (
    <main className="dots-pv flex min-w-0 flex-1 flex-col overflow-hidden bg-app text-ink animate-workspace-in" data-dots-providers>
      <header className="flex shrink-0 flex-col gap-3 border-b border-hairline/40 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-6">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-ink">{t("dots.pv.title")}</h1>
          <p className="mt-0.5 text-[13px] text-ink-secondary">{t("dots.pv.subtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="dots-btn dots-btn-primary dots-btn-sm" onClick={() => openSettings("connections")}>
            {t("dots.pv.add")}
          </button>
          <button type="button" className="dots-btn dots-btn-sm" onClick={() => openSettings("decisionModel")}>
            {t("dots.pv.decisionModels")}
          </button>
          <button type="button" className="dots-btn dots-btn-sm" onClick={() => openSettings("organization")}>
            {t("dots.pv.companyModels")}
          </button>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-5 sm:px-6">
          <section className="rounded-2xl border border-hairline/50 bg-card p-5" aria-label={t("dots.pv.usage.title")}>
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[15px] font-medium text-ink">{t("dots.pv.usage.title")}</h2>
              {state.instances.length > 0 && (
                <span className="text-[12px] tabular-nums text-ink-secondary">
                  {t("dots.pv.ready", { ready: String(counts.ready), total: String(counts.total) })}
                </span>
              )}
            </div>
            <ProviderUsageList showMeta />
          </section>

          <ProviderLimits />

          <section aria-label={t("dots.pv.manage")}>
            <AdminOnly>
              <EnginesSettings />
            </AdminOnly>
          </section>
        </div>
      </div>
    </main>
  );
}
