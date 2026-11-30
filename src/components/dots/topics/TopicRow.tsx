// One topic row: status first (a pet working, a card waiting on the person, archived, pinned), then the title,
// then when it last moved. The whole row opens the thread through the store's own actions; the copy button only
// copies a deep link and never navigates.
import { Archive, Check, Copy, Loader2, MessagesSquare, Pin } from "lucide-react";

import { cn } from "@/lib/cn";
import { intlLocale, t } from "@/lib/i18n";
import { localizedRelativeTime } from "@/lib/relative-time";
import type { ThreadListItem } from "@/lib/thread-list";

function StatusGlyph({ item }: { item: ThreadListItem }) {
  if (item.working) {
    return <Loader2 size={13} className="shrink-0 animate-spin text-accent" aria-label={t("dots.tp.working")} />;
  }
  if (item.waitingOnYou) {
    return <span className="size-2 shrink-0 rounded-full bg-warning" aria-label={t("dots.tp.waitingOnYou")} />;
  }
  if (item.archived) {
    return <Archive size={13} className="shrink-0 text-ink-tertiary" aria-hidden="true" />;
  }
  return <MessagesSquare size={13} className="shrink-0 text-ink-tertiary" aria-hidden="true" />;
}

export function TopicRow({ item, onOpen, onCopy, copied }: {
  item: ThreadListItem;
  onOpen: () => void;
  onCopy: () => void;
  copied: boolean;
}) {
  const title = item.title || t("dots.tp.untitled");
  return (
    <div
      data-topic-row={item.threadId}
      data-topic-status={item.working ? "working" : item.waitingOnYou ? "waiting" : item.archived ? "archived" : "idle"}
      className="group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-raised"
    >
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <StatusGlyph item={item} />
        <span className="truncate text-[13px] text-ink">{title}</span>
        {item.pinned && (
          <Pin size={11} className="shrink-0 text-ink-tertiary" aria-label={t("dots.tp.pinned")} />
        )}
        {item.waitingOnYou && (
          <span className="shrink-0 rounded-full bg-warning/15 px-1.5 text-[10px] font-semibold leading-4 text-warning">
            {t("dots.tp.waitingOnYou")}
          </span>
        )}
        <span className="ml-auto shrink-0 pl-2 text-[11px] tabular-nums text-ink-tertiary">
          {localizedRelativeTime(item.at, intlLocale())}
        </span>
      </button>
      <button
        type="button"
        onClick={onCopy}
        aria-label={t("dots.tp.copyLink")}
        title={t("dots.tp.copyLink")}
        className={cn(
          "shrink-0 rounded-md p-1 text-ink-tertiary opacity-0 transition-opacity hover:bg-ink/[0.07] hover:text-ink",
          "focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus group-hover:opacity-100",
        )}
      >
        {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
      </button>
    </div>
  );
}
