import { intlLocale, t } from "@/lib/i18n";

/** The next run times of a schedule that fires in this computer's local time (once, daily, interval). */
export function NextRunsPreview({ runs }: { runs: number[] }) {
  if (!runs.length) return null;
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "local";
  const format = new Intl.DateTimeFormat(intlLocale(), {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  return (
    <div className="space-y-1 text-[11px] leading-relaxed text-ink-secondary" aria-label={t("routines.nextRuns.label", { zone: timeZone })}>
      <div className="font-medium">{t("routines.nextRuns.label", { zone: timeZone })}</div>
      {runs.map((at) => (
        <div key={at}>
          <time dateTime={new Date(at).toISOString()}>{format.format(at)}</time>
        </div>
      ))}
      <div className="pt-1">{t("routines.nextRuns.localNote")}</div>
    </div>
  );
}
