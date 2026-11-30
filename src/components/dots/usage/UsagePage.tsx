// The dots Usage surface: provider rings on top (real /api/usage engine groups), then the shared
// dashboard (plan, credit, included-use meters, cloud hours, reset dates) and the run/trace ledger.
// Mounted inside DotsShell's canvas, so it fills the pane and scrolls its own body like the other
// dots sections; the openbot palette arrives through the data-dots-theme skin tokens.
import { UsageDashboard } from "@/components/usage/UsageDashboard";
import { useUsageDashboard } from "@/components/usage/use-usage-dashboard";
import { UsageSection } from "@/components/UsageSection";
import { t } from "@/lib/i18n";
import { ProviderUsageRings } from "./ProviderUsage";

export function UsagePage() {
  const plan = useUsageDashboard();
  return (
    <main className="dots-us flex min-w-0 flex-1 flex-col overflow-hidden bg-app text-ink animate-workspace-in" data-dots-usage>
      <header className="flex shrink-0 flex-col gap-1 border-b border-hairline/40 px-4 py-4 sm:px-6">
        <h1 className="text-xl font-semibold tracking-tight text-ink">{t("dots.us.title")}</h1>
        <p className="text-[13px] text-ink-secondary">{t("dots.us.subtitle")}</p>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-5 sm:px-6">
          <ProviderUsageRings resetsAt={plan.cloudHours?.resetsAt ?? plan.usage?.resetsAt ?? null} />
          <UsageDashboard />
          <UsageSection />
        </div>
      </div>
    </main>
  );
}
