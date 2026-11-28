import { memo, useMemo, type CSSProperties } from "react";
import { Check, Clock, Inbox, Plus, RotateCw } from "lucide-react";

import { cn } from "@/lib/cn";
import { activeLocale } from "@/lib/i18n";
import { localizedRelativeTime } from "@/lib/relative-time";
import { useStore } from "@/state/store";

export interface TaskItem {
  id: string;
  title: string;
  status: "needs-you" | "running" | "done" | "scheduled" | "archived";
  agentName?: string;
  agentHue?: number | null;
  updatedAt?: string;
  botId: string;
  threadId: string;
}

const SECTIONS: readonly { id: TaskItem["status"]; label: string }[] = [
  { id: "needs-you", label: "Needs you" },
  { id: "running", label: "Running" },
  { id: "scheduled", label: "Scheduled" },
  { id: "done", label: "Done" },
  { id: "archived", label: "Archived" },
];

function initialsOf(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join("");
}

function StatusMark({ status }: { status: TaskItem["status"] }) {
  if (status === "needs-you") return <span className="flex h-4 w-4 shrink-0 items-center justify-center"><span className="h-2.5 w-2.5 rounded-full bg-warning" /></span>;
  if (status === "running") return <span className="flex h-4 w-4 shrink-0 items-center justify-center"><RotateCw className="h-3.5 w-3.5 animate-spin text-accent motion-reduce:animate-none" strokeWidth={2} /></span>;
  if (status === "done") return <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-hairline text-ink-secondary"><Check className="h-2.5 w-2.5" strokeWidth={3} /></span>;
  if (status === "scheduled") return <span className="flex h-4 w-4 shrink-0 items-center justify-center"><Clock className="h-3.5 w-3.5 text-ink-secondary" strokeWidth={2} /></span>;
  return <span className="flex h-4 w-4 shrink-0 items-center justify-center"><span className="h-2 w-2 rounded-full bg-white/20" /></span>;
}

const TaskRow = memo(function TaskRow({ task, onOpen }: { task: TaskItem; onOpen: (task: TaskItem) => void }) {
  const name = task.agentName?.trim();
  const avatarStyle: CSSProperties = task.agentHue === null || task.agentHue === undefined ? {} : { backgroundColor: `hsl(${task.agentHue} 60% 45%)` };
  const when = task.updatedAt ? localizedRelativeTime(Date.parse(task.updatedAt), activeLocale()) : null;
  return (
    <button type="button" onClick={() => onOpen(task)}
      className={cn("group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-white/[0.03]", task.status === "archived" && "opacity-55")}>
      <StatusMark status={task.status} />
      <span className={cn("min-w-0 flex-1 truncate text-sm text-ink", task.status === "done" && "text-ink-secondary")}>{task.title}</span>
      {when ? <span className="hidden shrink-0 text-xs text-ink-secondary sm:block">{when}</span> : null}
      <span style={avatarStyle} className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-ink", !name && "bg-white/[0.06] text-ink-secondary")}>
        {name ? initialsOf(name) : "—"}
      </span>
    </button>
  );
});

/** Every conversation with work in it, from this computer's own state: a bot's tasks (or a group's), grouped by how each
 * stands. Opening one goes to that conversation; New task goes to a bot's chat, where a task begins. */
export function TasksPage() {
  const { state, dispatch } = useStore();

  const tasks = useMemo<TaskItem[]>(() => {
    const rows: TaskItem[] = [];
    const seen = new Set<string>();
    const statusOf = (busy: boolean | undefined, activity: string | undefined, unread: boolean | undefined, count: number, archived?: boolean): TaskItem["status"] => {
      if (archived) return "archived";
      if (busy) return "running";
      if (unread || activity === "waiting-on-you") return "needs-you";
      if (count > 1) return "scheduled";
      return "done";
    };
    for (const bot of state.bots) {
      if (bot.hidden) continue;
      const list = bot.tasks ?? [];
      for (const task of list) {
        const key = `bot:${bot.id}:${task.threadId}`;
        if (seen.has(key)) continue;
        seen.add(key);
        rows.push({
          id: key, botId: bot.id, threadId: task.threadId, title: task.title || bot.name,
          status: statusOf(task.busy ?? bot.busy, task.activity ?? bot.activity, task.unread, list.length, task.archivedAt !== undefined),
          agentName: bot.name, agentHue: null,
          ...(task.updatedAt ? { updatedAt: new Date(task.updatedAt).toISOString() } : {}),
        });
      }
      if (list.length === 0) {
        const key = `bot:${bot.id}:${bot.threadId}`;
        if (!seen.has(key)) {
          seen.add(key);
          rows.push({ id: key, botId: bot.id, threadId: bot.threadId, title: bot.name, status: statusOf(bot.busy, bot.activity, bot.unread, 1), agentName: bot.name, agentHue: null });
        }
      }
    }
    for (const group of state.groups) {
      for (const task of group.tasks ?? []) {
        const key = `group:${group.id}:${task.threadId}`;
        if (seen.has(key)) continue;
        seen.add(key);
        rows.push({
          id: key, botId: group.id, threadId: task.threadId, title: task.title || group.name,
          status: statusOf(task.working ?? group.working, task.activity, group.unread, (group.tasks ?? []).length, task.archivedAt !== undefined),
          agentName: group.name, agentHue: null,
          ...(task.updatedAt ? { updatedAt: new Date(task.updatedAt).toISOString() } : {}),
        });
      }
    }
    return rows;
  }, [state.bots, state.groups]);

  const grouped = useMemo(() => {
    const map = new Map<TaskItem["status"], TaskItem[]>();
    for (const section of SECTIONS) map.set(section.id, []);
    for (const task of tasks) map.get(task.status)?.push(task);
    return map;
  }, [tasks]);

  const openTask = (task: TaskItem) => {
    const bot = state.bots.find((candidate) => candidate.id === task.botId);
    if (bot) dispatch({ type: "select", id: bot.id });
    else dispatch({ type: "showChat" });
  };

  const newTask = () => {
    const bot = state.bots.find((candidate) => candidate.id === state.selectedId && !candidate.hidden) ?? state.bots.find((candidate) => !candidate.hidden);
    if (bot) dispatch({ type: "select", id: bot.id });
    dispatch({ type: "showChat" });
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-app text-ink">
      <header className="flex items-center justify-between gap-4 px-6 pt-6 pb-4">
        <div className="flex items-baseline gap-3">
          <h1 className="text-xl font-semibold tracking-tight">Tasks</h1>
          <span className="rounded-full border border-hairline bg-inset px-2 py-0.5 text-xs text-ink-secondary">{tasks.length}</span>
        </div>
        <button type="button" onClick={newTask} className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 text-sm font-medium text-white transition-opacity hover:opacity-90">
          <Plus className="h-3.5 w-3.5" />
          New task
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-6">
        {tasks.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-hairline bg-card"><Inbox className="h-6 w-6 text-ink-secondary" strokeWidth={1.5} /></span>
            <p className="text-base font-medium">No work yet</p>
            <p className="max-w-xs text-sm text-ink-secondary">Start a conversation with a bot and its work shows up here, grouped by what needs you, what runs and what is done.</p>
            <button type="button" onClick={newTask} className="mt-2 rounded-full bg-accent px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90">Start a task</button>
          </div>
        ) : (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 py-2">
            {SECTIONS.map((section) => {
              const items = grouped.get(section.id) ?? [];
              if (items.length === 0) return null;
              return (
                <section key={section.id} className="flex flex-col gap-1">
                  <div className="flex items-center gap-2 px-3 pb-1">
                    <h2 className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">{section.label}</h2>
                    <span className="rounded-full bg-white/[0.06] px-1.5 text-[11px] text-ink-secondary">{items.length}</span>
                  </div>
                  {items.map((task) => <TaskRow key={task.id} task={task} onOpen={openTask} />)}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}