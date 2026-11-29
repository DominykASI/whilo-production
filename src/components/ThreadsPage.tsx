// Threads: every conversation inside every channel, in one list, so a thread is found without first remembering which
// channel it lives in. It reads the channels the app already has (`collectThreads`), narrows them by the same tabs,
// query and channel the reference's Threads page offers, groups them by channel, and opens one with the channel's own
// thread switch. A row's menu copies a deep link to its newest message, built by `messageLink`.
import { useMemo, useState } from "react";
import { Archive, ArrowRight, Check, Copy, Hash, Loader2, MessagesSquare, Search } from "lucide-react";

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
import { BotAvatar } from "./Avatar";
import { EmptyState } from "./empty-state/EmptyState";

/** What a row says about its channel: the name, and the members as avatars, pets only. */
function ChannelHeading({ groupId, groupName, memberIds, bots }: {
  groupId: string;
  groupName: string;
  memberIds: readonly string[];
  bots: readonly Bot[];
}) {
  const members = memberIds
    .map((id) => bots.find((bot) => bot.id === id))
    .filter((bot): bot is Bot => Boolean(bot))
    .slice(0, 4);
  return (
    <div className="flex items-center gap-2 px-3 pb-1 pt-3">
      <Hash size={13} strokeWidth={2} className="shrink-0 text-ink-tertiary" aria-hidden="true" />
      <span className="text-[12px] font-semibold text-ink-secondary" data-thread-channel={groupId}>
        {groupName}
      </span>
      {members.length > 0 && (
        <span className="flex items-center -space-x-1.5">
          {members.map((bot) => (
            <span key={bot.id} className="rounded-full ring-1 ring-panel">
              <BotAvatar bot={bot} size={16} />
            </span>
          ))}
        </span>
      )}
    </div>
  );
}

function ThreadRow({ item, onOpen, onCopy, copied }: {
  item: ReturnType<typeof collectThreads>[number];
  onOpen: () => void;
  onCopy: () => void;
  copied: boolean;
}) {
  const title = item.title || t("threads.untitled");
  return (
    <div
      data-thread-row={item.threadId}
      className="group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-raised"
    >
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        {item.working ? (
          <Loader2 size={13} className="shrink-0 animate-spin text-accent" aria-label={t("threads.working")} />
        ) : item.archived ? (
          <Archive size={13} className="shrink-0 text-ink-tertiary" aria-hidden="true" />
        ) : (
          <MessagesSquare size={13} className="shrink-0 text-ink-tertiary" aria-hidden="true" />
        )}
        <span className="truncate text-[13px] text-ink">{title}</span>
        {item.waitingOnYou && (
          <span
            data-thread-waiting=""
            className="shrink-0 rounded-full bg-warning/15 px-1.5 text-[10px] font-semibold leading-4 text-warning"
          >
            {t("threads.waitingOnYou")}
          </span>
        )}
      </button>
      <button
        type="button"
        onClick={onCopy}
        aria-label={t("threads.copyLink")}
        title={t("threads.copyLink")}
        className="shrink-0 rounded-md p-1 text-ink-tertiary opacity-0 transition-opacity hover:bg-ink/[0.07] hover:text-ink focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus group-hover:opacity-100"
      >
        {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
      </button>
    </div>
  );
}

export function ThreadsPage() {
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

  // The app holds only the active thread's messages, so a link points at the thread and opening it lands on the
  // thread's newest message anyway.
  const copy = (groupId: string, threadId: string) => {
    const link = messageLink({ groupId, threadId, messageId: threadId });
    void navigator.clipboard?.writeText(`${location.origin}${link}`).then(() => {
      setCopiedId(threadId);
      window.setTimeout(() => setCopiedId((current) => (current === threadId ? null : current)), 1_200);
    });
  };

  const tabLabel: Record<ThreadTab, string> = {
    active: t("threads.tab.active"),
    archived: t("threads.tab.archived"),
    all: t("threads.tab.all"),
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-app text-ink">
      <header className="flex shrink-0 flex-col gap-3 border-b border-hairline/40 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-xl bg-accent/12 text-accent">
            <MessagesSquare size={16} aria-hidden="true" />
          </div>
          <h1 className="text-[15px] font-semibold tracking-tight">{t("threads.title")}</h1>
        </div>
        <label className="flex items-center gap-2 rounded-lg border border-hairline/40 bg-card px-2.5 py-1.5 focus-within:border-accent/50">
          <Search size={14} className="shrink-0 text-ink-tertiary" aria-hidden="true" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("threads.search")}
            aria-label={t("threads.search")}
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-tertiary"
          />
        </label>
        <div role="tablist" aria-label={t("threads.title")} className="flex items-center gap-1">
          {THREAD_TABS.map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              data-thread-tab={value}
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
              icon={MessagesSquare}
              title={t("es.threads.title")}
              body={t("es.threads.body")}
              example={{ title: t("es.threads.exampleTitle"), detail: t("es.threads.exampleDetail") }}
              primaryAction={{
                label: t("es.threads.start"),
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
            <p className="px-3 py-10 text-center text-[13px] text-ink-secondary">{t("threads.empty")}</p>
          )
        ) : (
          visible.map((group) => (
            <section key={group.groupId} data-thread-group={group.groupId} className="mb-1">
              <ChannelHeading
                groupId={group.groupId}
                groupName={group.groupName}
                memberIds={group.items[0]?.memberIds ?? []}
                bots={bots}
              />
              {group.items.map((item) => (
                <ThreadRow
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
            {t("threads.openChat")}
            <ArrowRight size={12} aria-hidden="true" />
          </button>
        </footer>
      )}
    </div>
  );
}