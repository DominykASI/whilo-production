import { RefreshCw, Sparkles, X } from "lucide-react";

import { RELEASES_URL, openExternalLink } from "@/lib/app-links";
import { t } from "@/lib/i18n";
import { useVersionUpdate, type PendingUpdate } from "./use-version-update";

/** The "new version available" toast for a page whose bundle the server has already replaced.
 * Bottom-left like the other notices; Refresh reloads into the new bundle, × and "Not now" snooze
 * this version for a week. */
export function UpdateToastCard({
  version,
  notes,
  onRefresh,
  onDismiss,
}: PendingUpdate & { onRefresh: () => void; onDismiss: () => void }) {
  return (
    <div
      role="status"
      className="animate-panel-in fixed bottom-4 left-[calc(var(--rail-beside,0px)_+_1rem)] z-50 w-[300px] rounded-xl border border-hairline/40 bg-panel p-3.5 shadow-2xl shadow-black/50"
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
          <Sparkles size={14} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-semibold text-ink">{t("up.title", { version })}</div>
          {notes.length > 0 && (
            <ul className="mt-1.5 space-y-1">
              {notes.map((note) => (
                <li key={note} className="flex gap-2 text-[13px] leading-5 text-ink-secondary">
                  <span aria-hidden className="mt-2 size-1 shrink-0 rounded-full bg-accent" />
                  <span className="min-w-0">{note}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t("common.close")}
          className="shrink-0 rounded-md p-1 text-ink-secondary hover:bg-control hover:text-ink"
        >
          <X size={14} aria-hidden />
        </button>
      </div>
      <div className="mt-2.5 flex items-center gap-2">
        <button
          type="button"
          onClick={onRefresh}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent py-1.5 text-[13px] font-medium text-white transition-colors hover:brightness-110"
        >
          <RefreshCw size={13} aria-hidden /> {t("up.refresh")}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-lg px-3 py-1.5 text-[13px] text-ink-secondary hover:bg-control hover:text-ink"
        >
          {t("notice.notNow")}
        </button>
        <button
          type="button"
          onClick={() => void openExternalLink(RELEASES_URL)}
          className="rounded-lg px-2 py-1.5 text-[13px] text-accent hover:underline"
        >
          {t("up.notes")}
        </button>
      </div>
    </div>
  );
}

export function UpdateToast() {
  const { update, dismiss } = useVersionUpdate();
  if (!update) return null;
  return <UpdateToastCard {...update} onRefresh={() => window.location.reload()} onDismiss={dismiss} />;
}
