import { CircleAlert, Clock3, Loader2, RefreshCw } from "lucide-react";
import type { WireAwaitingReply } from "../../shared/wire";
import type { LocaleKey } from "@/locales";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/cn";

const STATUS: Record<WireAwaitingReply["status"], { Icon: typeof Clock3; key: LocaleKey; className: string }> = {
  queued: { Icon: Clock3, key: "chat.awaiting.queued", className: "text-ink-secondary" },
  running: { Icon: Loader2, key: "chat.awaiting.running", className: "animate-spin text-success" },
  waiting: { Icon: CircleAlert, key: "chat.awaiting.waiting", className: "text-warning" },
  resume: { Icon: RefreshCw, key: "chat.awaiting.resume", className: "text-ink-secondary" },
};

/** The teammates this conversation asked and still waits on, one row each, from the server's live handoffs. */
export function AwaitingReplies({ awaiting }: { awaiting: readonly WireAwaitingReply[] }) {
  if (!awaiting.length) return null;
  return (
    <div data-awaiting-replies className="flex flex-col gap-1 px-1 pb-2" role="status">
      {awaiting.map((row, index) => {
        const { Icon, key, className } = STATUS[row.status];
        return (
          <div key={`${row.botId}:${index}`} className="flex items-start gap-2 rounded-lg border border-hairline/30 bg-card/60 px-3 py-2 text-[13px]">
            <Icon size={14} aria-hidden="true" className={cn("mt-0.5 shrink-0", className)} />
            <div className="min-w-0 flex-1">
              <span className="font-medium text-ink">{row.name ?? t("sidebar.preview.aBot")}</span>
              <span className="text-ink-secondary"> · {t(key)}</span>
              {row.preview ? <div className="truncate text-[12px] text-ink-secondary" title={row.preview}>{row.preview}</div> : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
