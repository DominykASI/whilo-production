import { useEffect, useMemo, useState } from "react";
import { Bot, Check, ChevronDown, ChevronRight, CircleAlert, Clock3, Loader2, OctagonX, X } from "lucide-react";
import { api } from "@/state/api";
import { useStore, type Bot as BotT, type Message } from "@/state/store";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import {
  activeSubagentCount,
  collectSubagentGroups,
  SUBAGENT_ACTIVE_STATUSES,
  type SubagentEntry,
  type SubagentGroup,
  type SubagentStatus,
} from "@/lib/subagent-dock";
import type { LocaleKey } from "@/locales";

const STATUS_META: Record<SubagentStatus, { Icon: typeof Clock3; key: LocaleKey; className: string }> = {
  queued: { Icon: Clock3, key: "sd.status.queued", className: "text-ink-secondary" },
  running: { Icon: Loader2, key: "sd.status.running", className: "animate-spin text-success" },
  waiting: { Icon: CircleAlert, key: "sd.status.waiting", className: "text-warning" },
  done: { Icon: Check, key: "sd.status.done", className: "text-ink-secondary" },
  failed: { Icon: OctagonX, key: "sd.status.failed", className: "text-danger" },
};

/** Live subagent groups for the whole fleet; recomputes on every store change,
 * which the SSE `bot` frames drive whenever a handoff or thread moves. */
export function useSubagentGroups(): SubagentGroup[] {
  const { state } = useStore();
  return useMemo(() => collectSubagentGroups(state.bots), [state.bots]);
}

/** Count of active delegations one bot spawned — the badge a sidebar row shows. */
export function useSubagentCount(botId: string): number {
  const { state } = useStore();
  return useMemo(() => activeSubagentCount(state.bots, botId), [state.bots, botId]);
}

export function SubagentBadge({ botId, className }: { botId: string; className?: string }) {
  const count = useSubagentCount(botId);
  if (!count) return null;
  return (
    <span
      data-subagent-badge={botId}
      title={t("sd.badge.title", { count })}
      className={cn("inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-accent/15 px-1 text-[10px] font-semibold tabular-nums text-accent", className)}
    >
      {count}
    </span>
  );
}

/** The child's thread a cancel or open action should target: the known thread,
 * else the thread currently working on the child bot. */
function resolveChildThread(bots: readonly BotT[], entry: SubagentEntry): string | undefined {
  if (entry.threadId) return entry.threadId;
  const child = bots.find((bot) => bot.id === entry.childBotId);
  const working = child?.tasks?.find((task) => task.busy === true || task.activity === "working" || task.activity === "waiting-on-you");
  return working?.threadId ?? child?.threadId;
}

function latestOutput(messages: readonly Message[]): string | undefined {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]!;
    if (message.role === "bot" && message.kind === "text" && message.text?.trim()) return message.text.trim();
  }
  return undefined;
}

/** The newest unanswered permission card in a thread's recent messages — the
 * only ask the dock can settle itself; questions and structured requests
 * still need the thread's own card UI. */
function pendingPermissionCard(messages: readonly Message[]): { requestId: string } | undefined {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const card = messages[index]!.card;
    if (!card?.requestId || !card.tool || card.answered || card.dismissed || card.expired || card.pendingAnswer || card.skillRequest) continue;
    return { requestId: card.requestId };
  }
  return undefined;
}

function SubagentRow({ entry, bots }: { entry: SubagentEntry; bots: readonly BotT[] }) {
  const { dispatch } = useStore();
  const [open, setOpen] = useState(false);
  const [tail, setTail] = useState<string | null | undefined>(undefined);
  const [approving, setApproving] = useState(false);
  const meta = STATUS_META[entry.status];
  const active = SUBAGENT_ACTIVE_STATUSES.includes(entry.status);
  const threadId = resolveChildThread(bots, entry);

  useEffect(() => {
    if (!open || tail !== undefined || !threadId) return;
    let cancelled = false;
    api<{ messages?: Message[] }>(`/api/threads/${threadId}/messages?limit=30`)
      .then((page) => { if (!cancelled) setTail(latestOutput(page.messages ?? []) ?? null); })
      .catch(() => { if (!cancelled) setTail(null); });
    return () => { cancelled = true; };
  }, [open, tail, threadId]);

  const openThread = () => {
    if (threadId) dispatch({ type: "switchTask", botId: entry.childBotId, threadId });
  };
  const approve = () => {
    if (!threadId || approving) return;
    setApproving(true);
    api<{ messages?: Message[] }>(`/api/threads/${threadId}/messages?limit=30`)
      .then((page) => {
        const pending = pendingPermissionCard(page.messages ?? []);
        if (!pending) { openThread(); return; }
        return api(`/api/threads/${threadId}/respond`, {
          method: "POST",
          body: JSON.stringify({ requestId: pending.requestId, behavior: "allow" }),
        });
      })
      .catch((error) => dispatch({ type: "error", message: error instanceof Error ? error.message : String(error) }))
      .finally(() => setApproving(false));
  };
  const cancel = () => {
    if (!threadId) return;
    dispatch({ type: "interrupt", botId: entry.childBotId, threadId });
  };

  return (
    <li className="px-2 py-1">
      <div className="flex items-center gap-1.5 rounded-md px-1.5 py-1 hover:bg-raised/60">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
        >
          {open ? <ChevronDown size={12} aria-hidden="true" className="shrink-0 text-ink-secondary" /> : <ChevronRight size={12} aria-hidden="true" className="shrink-0 text-ink-secondary" />}
          <meta.Icon size={13} aria-hidden="true" className={cn("shrink-0", meta.className)} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[12.5px] font-medium text-ink">{entry.childName ?? t("sidebar.preview.aBot")}</span>
            {entry.preview ? <span className="block truncate text-[11.5px] text-ink-secondary">{entry.preview}</span> : null}
          </span>
          <span className="shrink-0 text-[11px] text-ink-secondary">{t(meta.key)}</span>
        </button>
        {active && (
          <span className="flex shrink-0 items-center gap-0.5">
            {entry.needsPerson && threadId && (
              <button
                type="button"
                onClick={approve}
                disabled={approving}
                title={t("sd.action.approveHint")}
                className="flex h-6 items-center gap-1 rounded-md border border-hairline/50 px-1.5 text-[11px] text-ink-secondary hover:bg-raised hover:text-ink disabled:opacity-60"
              >
                {approving ? <Loader2 size={11} aria-hidden="true" className="animate-spin" /> : <Check size={11} aria-hidden="true" />}
                {t("sd.action.approve")}
              </button>
            )}
            {threadId && (
              <button
                type="button"
                onClick={cancel}
                title={t("sd.action.cancelHint")}
                aria-label={t("sd.action.cancel")}
                className="flex size-6 items-center justify-center rounded-md text-ink-secondary hover:bg-danger/10 hover:text-danger"
              >
                <X size={12} aria-hidden="true" />
              </button>
            )}
          </span>
        )}
      </div>
      {open && (
        <div className="ml-6 mr-1 mb-1 rounded-md border border-hairline/30 bg-inset/40 px-2.5 py-2 text-[11.5px]">
          <div className="flex items-center gap-1.5 text-ink-secondary">
            <span className="font-medium text-ink">{entry.title || entry.preview || entry.childName}</span>
            {entry.updatedAt ? <span className="tabular-nums">· {new Date(entry.updatedAt).toLocaleString()}</span> : null}
          </div>
          <div className="mt-1 text-ink-secondary">
            {tail === undefined ? t("sd.output.loading") : tail ? tail : t("sd.output.empty")}
          </div>
          {threadId && (
            <button type="button" onClick={openThread} className="mt-1.5 text-[11px] text-accent hover:underline">
              {t("sd.action.open")}
            </button>
          )}
        </div>
      )}
    </li>
  );
}

/** Dock panel: every bot's spawned subagents, live from the store's SSE-fed state. */
export function SubagentDock({ className }: { className?: string }) {
  const groups = useSubagentGroups();
  const { state } = useStore();
  const total = groups.reduce((sum, group) => sum + group.active, 0);
  if (!groups.length) return null;
  return (
    <section
      data-subagent-dock
      aria-label={t("sd.title")}
      className={cn("mx-2 mb-2 overflow-hidden rounded-lg border border-hairline/40 bg-inset/30", className)}
    >
      <div className="flex items-center gap-1.5 px-2.5 pb-1 pt-1.5 text-[12px] font-medium text-ink-secondary">
        <Bot size={12} aria-hidden="true" className="shrink-0" />
        <span className="min-w-0 flex-1 truncate">{t("sd.title")}</span>
        {total > 0 && <span className="text-[11px] font-normal tabular-nums">{t("sd.activeCount", { count: total })}</span>}
      </div>
      <div className="max-h-72 overflow-y-auto pb-1">
        {groups.map((group) => (
          <div key={group.parent.id} className="px-1.5 pb-1">
            <div className="flex items-center gap-1.5 px-1.5 pt-1 text-[11px] font-medium text-ink-secondary">
              <span className="truncate">{group.parent.name}</span>
              {group.active > 0 && <span className="tabular-nums">· {group.active}</span>}
            </div>
            <ul>
              {group.entries.map((entry) => <SubagentRow key={entry.key} entry={entry} bots={state.bots} />)}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
