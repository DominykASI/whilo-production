// The compact "what am I using" chip for headers and sidebars: the tightest included-use figure (the plan's
// AI credit when one is reported, else the busiest meter) and the cloud-desktop hours, e.g.
// "3.2k / 10k voice · 14h / 80h cloud". Renders nothing until real numbers arrive.
import { t } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { usd, cloudPlanLabel } from "@/lib/cloud-plan";
import { meterLabel } from "@/lib/usage-meter";
import { useUsageDashboard, type UsageDashboardData } from "./use-usage-dashboard";
import { compactAmount, compactHours } from "./usage-format";

/** The chip's text and tone, pure so tests and parents can render it without the hook. */
export function usageChipView(data: UsageDashboardData): { text: string; title: string; tone: "ok" | "near" | "full" } | null {
  const segments: string[] = [];
  if (data.credit?.state === "active") {
    segments.push(t("us.chip.credit", { left: usd(data.credit.remainingUsd), granted: usd(data.credit.grantedUsd) }));
  } else if (data.worst) {
    segments.push(t("us.chip.meter", {
      used: compactAmount(Math.min(data.worst.meter.used, data.worst.meter.max)),
      max: compactAmount(data.worst.meter.max),
      kind: meterLabel(data.worst.meter.kind),
    }));
  }
  if (data.cloudHours) {
    segments.push(t("us.chip.cloudHours", { used: compactHours(data.cloudHours.used), max: compactHours(data.cloudHours.max) }));
  }
  if (!segments.length) return null;
  const tone = data.anyFull || data.cloudHours?.band === "full" || data.worst?.band === "full" ? "full"
    : data.anyNear || data.cloudHours?.band === "near" || data.worst?.band === "near" ? "near" : "ok";
  const plan = data.tier ? cloudPlanLabel(data.tier) : null;
  return { text: segments.join(" · "), title: plan ? `${plan} — ${segments.join(" · ")}` : segments.join(" · "), tone };
}

export function UsageChipLabel({ data }: { data: UsageDashboardData }) {
  const view = usageChipView(data);
  if (!view) return null;
  return (
    <span tabIndex={0} title={view.title} aria-label={view.title} data-usage-chip data-tone={view.tone}
      className={cn("shrink-0 rounded-full bg-raised px-2.5 py-1 text-[12px] tabular-nums",
        view.tone === "full" ? "text-danger" : view.tone === "near" ? "text-warning" : "text-ink-secondary")}>
      {view.text}
    </span>
  );
}

export function UsageChip() {
  const data = useUsageDashboard();
  if (data.loading && !data.usage && !data.cloudHours) return null;
  return <UsageChipLabel data={data} />;
}
