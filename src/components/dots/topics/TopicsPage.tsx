// Topics (the openbot.run "Tópicos" surface): every long-running thread in the app, grouped by the channel it lives
// in, with live status on each row. Mounted inside DotsShell's canvas; the openbot palette arrives through the
// data-dots-theme skin tokens. The list reads the same `collectThreads` data the Threads page uses and opens a
// row through the same store actions, so a topic lands in its channel's conversation exactly like Threads does.
import { useMemo, useState } from "react";
import { ArrowRight, Layers, MessagesSquare, Search } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { messageLink } from "@/lib/message-permalink";
import {
  THREAD_TABS,
  collectThreads,
  countsOf,
  filterThreads,
  groupThreads,
  type ThreadTab,
} from "@/lib/thread-list";
import { useStore, type Bot, type Group } from "@/state/store";
import { EmptyState } from "../../empty-state/EmptyState";
import { TopicGroupHeader } from "./TopicGroupHeader";
import { TopicRow } from "./TopicRow";

export function TopicsPage() {
  const { state, dispatch } = useStore();
  const [tab, setTab] = useState<ThreadTab>("active");
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const groups = state.groups as Group[];
  const bots = state.bots as Bot[];

  const all = useMemo(() => collectThreads(groups), [groups]);
  const counts = useMemo(() => countsOf(all), [all]);
  const visible = useMemo(() => groupThreads(filterThreads(all, { tab, query })), [all, tab, query]);

  const open = (groupId: string, threadId: string) => {
    dispatch({ type: "select", id: groupId });
    dispatch({ type: "switchGroupTask", groupId, threadId });
  };

  const copy = (groupId: string, threadId: string) => {
    const link = messageLink({ groupId, threadId, messageId: threadId });
    void navigator.clipboard?.writeText(`${location.origin}${link}`).then(() => {
      setCopiedId(threadId);
      window.setTimeout(() => setCopiedId((current) => (current === threadId ? null : current)), 1_200);
    });
  };

  const tabLabel: Record<ThreadTab, string> = {
    active: t("dots.tp.tab.active"),
    archived: t("dots.tp.tab.archived"),
    all: t("dots.tp.tab.all"),
  };

  return (
    <main className="dots-topics flex min-w-0 flex-1 flex-col overflow-hidden bg-app text-ink animate-workspace-in" data-dots-topics>
      <header className="flex shrink-0 flex-col gap-3 border-b border-hairline/40 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-xl bg-accent/12 text-accent">
            <Layers size={16} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[15px] font-semibold tracking-tight">{t("dots.tp.title")}</h1>
            <p className="truncate text-[12px] text-ink-secondary">{t("dots.tp.subtitle")}</p>
          </div>
        </div>
        <label className="flex items-center gap-2 rounded-lg border border-hairline/40 bg-card px-2.5 py-1.5 focus-within:border-accent/50">
          <Search size={14} className="shrink-0 text-ink-tertiary" aria-hidden="true" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("dots.tp.search")}
            aria-label={t("dots.tp.search")}
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-tertiary"
          />
        </label>
        <div role="tablist" aria-label={t("dots.tp.title")} className="flex items-center gap-1">
          {THREAD_TABS.map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              data-topic-tab={value}
              onClick={() => setTab(value)}
              className={cn(
                "flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors",
                tab === value ? "bg-accent/12 text-accent" : "text-ink-secondary hover:bg-raised hover:text-ink",
              )}
            >
              {tabLabel[value]}
              <span className="text-[11px] tabular-nums opacity-70">{counts[value]}</span>
            </button>
          ))}
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-6">
        {visible.length === 0 ? (
          all.length === 0 ? (
            <EmptyState
              className="mt-8"
              icon={Layers}
              title={t("dots.tp.es.title")}
              body={t("dots.tp.es.body")}
              example={{ title: t("dots.tp.es.exampleTitle"), detail: t("dots.tp.es.exampleDetail") }}
              primaryAction={{
                label: t("dots.tp.es.start"),
                icon: MessagesSquare,
                onClick: () => {
                  const channel = groups.find((group) => !group.dm);
                  if (channel) {
                    dispatch({ type: "select", id: channel.id });
                    dispatch({ type: "newGroupTask", groupId: channel.id });
                  } else {
                    dispatch({ type: "showChat" });
                  }
                },
              }}
            />
          ) : (
            <p className="px-3 py-10 text-center text-[13px] text-ink-secondary">{t("dots.tp.empty")}</p>
          )
        ) : (
          visible.map((group) => (
            <section key={group.groupId} data-topic-section={group.groupId} className="mb-1">
              <TopicGroupHeader
                groupId={group.groupId}
                groupName={group.groupName}
                memberIds={group.items[0]?.memberIds ?? []}
                bots={bots}
                count={group.items.length}
              />
              {group.items.map((item) => (
                <TopicRow
                  key={`${item.groupId}:${item.threadId}`}
                  item={item}
                  copied={copiedId === item.threadId}
                  onOpen={() => open(item.groupId, item.threadId)}
                  onCopy={() => copy(item.groupId, item.threadId)}
                />
              ))}
            </section>
          ))
        )}
      </div>

      {all.length > 0 && (
        <footer className="flex shrink-0 items-center justify-end border-t border-hairline/40 px-5 py-2">
          <button
            type="button"
            onClick={() => dispatch({ type: "showChat" })}
            className="flex items-center gap-1 text-[12px] font-medium text-ink-secondary hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {t("dots.tp.openChat")}
            <ArrowRight size={12} aria-hidden="true" />
          </button>
        </footer>
      )}
    </main>
  );
}
