import { MessageCircle, Settings2, X } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { botModel, BotEngineMark } from "@/components/BotModelBadge";
import { botUnreadCount } from "@/lib/bot-unread";
import { stateForBot } from "@/lib/mascot";
import { visibleMessages, type Bot } from "@/state/store";
import { useEffect, useMemo } from "react";
import { BotAvatar } from "@/components/Avatar";
import { threadUpdatedLabel } from "@/components/SidebarThreadRow";
import { openBotSettings } from "@/components/bot-panel/panel-link";
import { useStore } from "@/state/store";
import { botCardStatus, botLastActivityAt, type BotCardStatus } from "./bots-activity";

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

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-xl border border-hairline bg-inset px-3 py-2.5">
      <span className="text-[11px] uppercase tracking-wide text-ink-tertiary">{label}</span>
      <span className="text-sm font-medium text-ink">{value}</span>
    </div>
  );
}

/** The dots-mode bot detail panel: who the bot is, what it runs on, and the doors back into its chat and settings.
 * It slides over the page on narrow screens and docks on the right on wide ones. */
export function BotDetailPanel({ bot, onClose, onOpenChat }: {
  bot: Bot;
  onClose: () => void;
  onOpenChat: () => void;
}) {
  const { state, dispatch } = useStore();
  const queued = state.pendingQueued ?? {};
  const instances = state.instances;
  const status = botCardStatus(bot, queued);
  const statusLabel = t(STATUS_LABEL_KEY[status]);
  const model = botModel(bot, instances);
  const routines = useMemo(() => state.routines.filter((routine) => routine.botId === bot.id), [state.routines, bot.id]);
  const threadCount = (bot.tasks ?? []).filter((task) => !task.routineRunId).length || 1;
  const unread = botUnreadCount(bot);
  const lastActive = botLastActivityAt(bot);
  const visible = useMemo(() => visibleMessages(bot), [bot]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <>
      <div aria-hidden="true" onClick={onClose} className="fixed inset-0 z-40 bg-black/50 lg:hidden" />
      <aside aria-label={t("dots.bt.detail.aria", { name: bot.name })}
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col border-l border-hairline bg-panel shadow-2xl lg:static lg:z-auto lg:w-[340px] lg:max-w-none lg:shrink-0 lg:shadow-none">
        <header className="flex items-center justify-between gap-2 border-b border-hairline px-4 py-3">
          <span className="text-[13px] font-medium text-ink-secondary">{t("dots.bt.detail.title")}</span>
          <button type="button" onClick={onClose} aria-label={t("dots.bt.detail.close")}
            className="flex size-8 items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-raised hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
            <X size={16} strokeWidth={1.75} />
          </button>
        </header>

        <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-4 py-5">
          <div className="flex flex-col items-center gap-3 text-center">
            <span className="relative">
              <BotAvatar bot={bot} state={stateForBot({ ...bot, messages: visible })} size={88} motion="none" motionKey={0} animated={status === "working"} />
              <span aria-hidden="true" className={cn("absolute -bottom-1 -right-1 size-4 rounded-full ring-4 ring-panel", STATUS_DOT[status])} />
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-semibold tracking-tight text-ink">{bot.name}</h2>
              {bot.title.trim() && <p className="text-sm text-ink-secondary">{bot.title.trim()}</p>}
              <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-inset px-2.5 py-1 text-xs text-ink-secondary">
                  <span aria-hidden="true" className={cn("size-1.5 rounded-full", STATUS_DOT[status])} />
                  {statusLabel}
                </span>
                {model && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-inset px-2.5 py-1 text-xs text-ink-secondary">
                    <BotEngineMark bot={bot} instances={instances} />
                    {model.label}
                  </span>
                )}
              </div>
            </div>
          </div>

          {bot.description.trim() ? (
            <p className="text-sm leading-relaxed text-ink-secondary">{bot.description}</p>
          ) : (
            <p className="text-sm leading-relaxed text-ink-tertiary">{t("dots.bt.detail.noDescription")}</p>
          )}

          <div className="grid grid-cols-2 gap-2">
            <Stat label={t("dots.bt.detail.threads")} value={String(threadCount)} />
            <Stat label={t("dots.bt.detail.unread")} value={String(unread)} />
            <Stat label={t("dots.bt.detail.routines")} value={String(routines.length)} />
            <Stat label={t("dots.bt.detail.lastActive")} value={lastActive ? threadUpdatedLabel(lastActive, Date.now()) : "—"} />
          </div>

          {routines.length > 0 && (
            <section className="flex flex-col gap-2">
              <h3 className="text-[13px] font-medium text-ink-secondary">{t("dots.bt.detail.routinesTitle")}</h3>
              <ul className="flex flex-col gap-1.5">
                {routines.slice(0, 6).map((routine) => (
                  <li key={routine.id} className="flex items-center justify-between gap-2 rounded-lg border border-hairline bg-inset px-3 py-2 text-sm">
                    <span className="truncate text-ink">{routine.name}</span>
                    <span className={cn("shrink-0 text-xs", routine.enabled ? "text-success" : "text-ink-tertiary")}>
                      {routine.enabled ? t("dots.bt.detail.routineOn") : t("dots.bt.detail.routineOff")}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="mt-auto flex flex-col gap-2 border-t border-hairline pt-4">
            <button type="button" onClick={onOpenChat}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
              <MessageCircle size={15} strokeWidth={1.75} />
              {t("dots.bt.detail.openChat")}
            </button>
            <button type="button" onClick={() => openBotSettings(dispatch, "overview", { botId: bot.id })}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-hairline bg-card px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-raised focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
              <Settings2 size={15} strokeWidth={1.75} />
              {t("dots.bt.detail.settings")}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
