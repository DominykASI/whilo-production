import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Bot as BotIcon, Info, Loader2, MessageCircle, Plus, Search, Settings2 } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { botModel, BotEngineMark } from "@/components/BotModelBadge";
import { botUnreadCount } from "@/lib/bot-unread";
import { lastNonReceipt } from "@/lib/receipts";
import { stateForBot } from "@/lib/mascot";
import { useShowThreads } from "@/lib/thread-preferences";
import { openBotSettings } from "@/components/bot-panel/panel-link";
import { openBotRow } from "@/state/thread-navigation";
import { useStore, visibleMessages, type Bot } from "@/state/store";
import { threadUpdatedLabel } from "@/components/SidebarThreadRow";
import { NewBotDialog } from "@/components/lazy-screens";
import { BotAvatar } from "@/components/Avatar";
import { AvatarActivityDot } from "@/components/SidebarRowMarkers";
import { sidebarBotStatus } from "@/components/SidebarBotActivity";
import { BOT_CARD_FILTERS, botCardStatus, botLastActivityAt, botMatchesFilter, botMatchesQuery, type BotCardFilter, type BotCardStatus } from "./bots-activity";
import { BotDetailPanel } from "./BotDetailPanel";

const STATUS_DOT: Record<BotCardStatus, string> = {
  waiting: "bg-warning",
  working: "bg-success",
  teammate: "bg-accent",
  queued: "bg-ink-secondary",
  unread: "bg-accent",
  idle: "border border-ink-tertiary bg-transparent",
};

const STATUS_LABEL_KEY = {
  waiting: "dots.bt.status.waiting",
  working: "dots.bt.status.working",
  teammate: "dots.bt.status.teammate",
  queued: "dots.bt.status.queued",
  unread: "dots.bt.status.unread",
  idle: "dots.bt.status.idle",
} as const;

const FILTER_KEY: Record<BotCardFilter, "dots.bt.filter.all" | "dots.bt.filter.needsYou" | "dots.bt.filter.working" | "dots.bt.filter.unread"> = {
  all: "dots.bt.filter.all",
  needsYou: "dots.bt.filter.needsYou",
  working: "dots.bt.filter.working",
  unread: "dots.bt.filter.unread",
};

function botPreview(bot: Bot): string {
  const last = lastNonReceipt(visibleMessages(bot));
  const text = last?.text?.replace(/\s+/g, " ").trim();
  if (text) return text;
  return bot.description.trim();
}

function BotCard({ bot, onDetails }: {
  bot: Bot;
  onDetails: () => void;
}) {
  const { state, dispatch } = useStore();
  const showThreads = useShowThreads();
  const queued = state.pendingQueued ?? {};
  const status = botCardStatus(bot, queued);
  const { waiting, working, teammateWait, queued: hasQueued } = sidebarBotStatus(bot, queued);
  const unread = botUnreadCount(bot);
  const model = botModel(bot, state.instances);
  const activityAt = botLastActivityAt(bot);
  const visible = visibleMessages(bot);
  const onScreen = state.activeView === "chat" && state.selectedId === bot.id;

  const open = () => openBotRow(dispatch, bot, showThreads, onScreen);

  return (
    <article data-active={onScreen ? "" : undefined}
      className={cn("group relative flex flex-col gap-3 rounded-2xl border bg-card p-4 transition-colors hover:border-ink-tertiary/40 hover:bg-raised/30",
        onScreen ? "border-accent/50 bg-raised/40" : "border-hairline")}>
      <button type="button" onClick={open} aria-label={t("dots.bt.card.openAria", { name: bot.name })}
        className="absolute inset-0 rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent" />
      <div className="pointer-events-none relative flex items-start gap-3">
        <span className="relative shrink-0">
          <BotAvatar bot={bot} state={stateForBot({ ...bot, messages: visible })} size={56} motion="none" motionKey={0} animated={working} />
          <span aria-hidden="true" data-testid={`dots-status-${status}`}
            title={t(STATUS_LABEL_KEY[status])}
            className={cn("absolute -bottom-1 -right-1 size-3.5 rounded-full ring-4 ring-card", STATUS_DOT[status])} />
          <AvatarActivityDot activity={working ? "working" : teammateWait ? "teammate" : hasQueued && !waiting ? "queued" : null} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[15px] font-semibold text-ink">{bot.name}</h3>
            {unread > 0 && (
              <span className="shrink-0 rounded-full bg-accent px-1.5 py-px text-[11px] font-semibold leading-4 text-white">{unread}</span>
            )}
          </div>
          {bot.title.trim() && <p className="truncate text-[13px] text-ink-secondary">{bot.title.trim()}</p>}
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className={cn("inline-flex items-center gap-1.5 rounded-full border border-hairline bg-inset px-2 py-0.5 text-[11px] text-ink-secondary", status === "idle" && "opacity-70")}>
              <span aria-hidden="true" className={cn("size-1.5 rounded-full", STATUS_DOT[status])} />
              {t(STATUS_LABEL_KEY[status])}
            </span>
            {model && (
              <span className="inline-flex items-center gap-1 rounded-full border border-hairline bg-inset px-2 py-0.5 text-[11px] text-ink-secondary">
                <BotEngineMark bot={bot} instances={state.instances} />
                {model.label}
              </span>
            )}
          </div>
        </div>
        {activityAt > 0 && (
          <time dateTime={new Date(activityAt).toISOString()} className="shrink-0 text-[11px] text-ink-tertiary">
            {threadUpdatedLabel(activityAt, Date.now())}
          </time>
        )}
      </div>
      <p className="pointer-events-none relative line-clamp-2 min-h-10 text-[13px] leading-snug text-ink-secondary">{botPreview(bot)}</p>
      <div className="pointer-events-none relative flex items-center justify-end gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
        <button type="button" onClick={(event) => { event.stopPropagation(); onDetails(); }} aria-label={t("dots.bt.card.detailsAria", { name: bot.name })}
          className="pointer-events-auto flex size-8 items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-raised hover:text-ink focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
          <Info size={15} strokeWidth={1.75} />
        </button>
        <button type="button" onClick={(event) => { event.stopPropagation(); openBotSettings(dispatch, "overview", { botId: bot.id }); }} aria-label={t("dots.bt.card.settingsAria", { name: bot.name })}
          className="pointer-events-auto flex size-8 items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-raised hover:text-ink focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
          <Settings2 size={15} strokeWidth={1.75} />
        </button>
        <button type="button" onClick={(event) => { event.stopPropagation(); open(); }} aria-label={t("dots.bt.card.openChatAria", { name: bot.name })}
          className="pointer-events-auto flex size-8 items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-raised hover:text-ink focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
          <MessageCircle size={15} strokeWidth={1.75} />
        </button>
      </div>
    </article>
  );
}

/** The dots-mode Bots surface: every bot as a card with its avatar, status, model and last activity, the way
 * openbot.run's agent rail reads. Data is the app's own store — the same bots the sidebar lists. */
export function BotsPage() {
  const { state, dispatch } = useStore();
  const showThreads = useShowThreads();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<BotCardFilter>("all");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const bots = useMemo(() => state.bots.filter((bot) => !bot.hidden), [state.bots]);
  const queued = state.pendingQueued ?? {};
  const filtered = useMemo(
    () => bots.filter((bot) => botMatchesQuery(bot, query) && botMatchesFilter(bot, queued, filter)),
    [bots, query, queued, filter],
  );
  const detail = detailId ? bots.find((bot) => bot.id === detailId) ?? null : null;
  const needsYou = useMemo(() => bots.filter((bot) => botCardStatus(bot, queued) === "waiting").length, [bots, queued]);

  const openBot = (bot: Bot) => {
    const onScreen = state.activeView === "chat" && state.selectedId === bot.id;
    openBotRow(dispatch, bot, showThreads, onScreen);
  };

  return (
    <main className="dots-bots flex h-full min-h-0 min-w-0 flex-1 animate-workspace-in bg-app text-ink">
      <div className="flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#007cf7]/15 text-[#007cf7]">
              <BotIcon size={17} strokeWidth={1.75} />
            </span>
            <div className="flex min-w-0 items-baseline gap-3">
              <h1 className="text-xl font-semibold tracking-tight">{t("dots.bt.title")}</h1>
              <span className="rounded-full border border-hairline bg-inset px-2 py-0.5 text-xs text-ink-secondary">{filtered.length}</span>
              {needsYou > 0 && (
                <span className="rounded-full bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning">{t("dots.bt.needsYou", { count: needsYou })}</span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex w-full items-center gap-2 rounded-full border border-hairline bg-inset px-3 py-1.5 sm:w-64">
              <Search className="h-4 w-4 shrink-0 text-ink-secondary" strokeWidth={1.75} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("dots.bt.search")}
                className="w-full bg-transparent text-sm text-ink placeholder:text-ink-secondary focus:outline-none" />
            </div>
            <button type="button" onClick={() => setCreating(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 text-sm font-medium text-white transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
              <Plus className="h-3.5 w-3.5" />
              {t("dots.bt.new")}
            </button>
          </div>
        </header>

        <div className="flex flex-wrap gap-2" role="group" aria-label={t("dots.bt.filtersAria")}>
          {BOT_CARD_FILTERS.map((option) => (
            <button key={option} type="button" onClick={() => setFilter(option)} aria-pressed={filter === option}
              className={cn("rounded-full px-3 py-1.5 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent",
                filter === option ? "bg-accent text-white" : "border border-hairline bg-card text-ink-secondary hover:text-ink")}>
              {t(FILTER_KEY[option])}
            </button>
          ))}
        </div>

        {!state.hydrated ? (
          <div className="flex items-center justify-center py-16 text-ink-secondary">
            <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-hairline bg-card px-6 py-16 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-hairline bg-inset"><BotIcon className="h-6 w-6 text-accent" strokeWidth={1.5} /></span>
            <p className="text-base font-medium">{bots.length === 0 ? t("dots.bt.empty.title") : t("dots.bt.empty.noMatch")}</p>
            <p className="max-w-sm text-sm text-ink-secondary">
              {bots.length === 0 ? t("dots.bt.empty.body") : t("dots.bt.empty.noMatchBody")}
            </p>
            {bots.length === 0 && (
              <button type="button" onClick={() => setCreating(true)}
                className="mt-2 rounded-full bg-accent px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
                {t("dots.bt.empty.cta")}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 pb-6 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {filtered.map((bot) => (
              <BotCard key={bot.id} bot={bot} onDetails={() => setDetailId(bot.id)} />
            ))}
          </div>
        )}
      </div>

      {detail && <BotDetailPanel bot={detail} onClose={() => setDetailId(null)} onOpenChat={() => { setDetailId(null); openBot(detail); }} />}
      {creating && createPortal(<NewBotDialog onClose={() => setCreating(false)} />, document.body)}
    </main>
  );
}
