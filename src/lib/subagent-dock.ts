// Subagent dock derivation: which threads a bot delegated and how each stands.
// Two wire signals carry it: `task.awaiting` rows (live handoffs the thread still
// waits on, from the server's runtime coordinator) and `task.openedBy` on the
// receiving bot's threads (every thread a bot opened on itself or a teammate).
import type { Bot, Task } from "@/state/store";

export type SubagentStatus = "queued" | "running" | "waiting" | "done" | "failed";

export const SUBAGENT_ACTIVE_STATUSES: readonly SubagentStatus[] = ["queued", "running", "waiting"];

/** Finished entries stay listed this long after their last update. */
export const SUBAGENT_RECENT_MS = 24 * 60 * 60 * 1000;

export interface SubagentEntry {
  /** Stable React key: parent, child and thread when known. */
  key: string;
  parentBotId: string;
  parentName: string;
  childBotId: string;
  childName?: string;
  /** The child's thread this delegation runs in; absent while only the live handoff is known. */
  threadId?: string;
  /** The parent's thread that delegated (the one carrying `awaiting`). */
  parentThreadId?: string;
  /** Delegation brief or thread title. */
  title?: string;
  /** Latest known words: the brief on a live row, else the thread title. */
  preview?: string;
  status: SubagentStatus;
  /** Epoch ms of the newest signal behind this entry. */
  updatedAt?: number;
  /** The child thread asks the person something (approval or question). */
  needsPerson?: boolean;
}

export interface SubagentGroup {
  parent: Bot;
  active: number;
  entries: SubagentEntry[];
}

const AWAITING_STATUS: Record<string, SubagentStatus> = {
  queued: "queued",
  running: "running",
  waiting: "waiting",
  resume: "running",
};

function spawnedStatus(task: Task): SubagentStatus {
  if (task.activity === "dead") return "failed";
  if (task.activity === "waiting-on-you") return "waiting";
  if (task.busy === true || task.activity === "working") return "running";
  return "done";
}

function entryThreads(bot: Bot): Task[] {
  if (!bot.tasks?.length) {
    return [{
      threadId: bot.threadId, title: bot.title || bot.name, createdAt: 0,
      busy: bot.busy, activity: bot.activity, awaiting: bot.awaiting,
      waitingForTeammates: bot.waitingForTeammates,
    }];
  }
  // `bot.awaiting` describes the bot's main thread; a task list that carries
  // the main thread without its own `awaiting` still owes those rows.
  return bot.tasks.map((task) =>
    task.threadId === bot.threadId && !task.awaiting && bot.awaiting
      ? { ...task, awaiting: bot.awaiting }
      : task);
}

/** Every delegation visible on `bots`, grouped under the bot that spawned it. */
export function collectSubagentGroups(bots: readonly Bot[], now = Date.now()): SubagentGroup[] {
  const byId = new Map(bots.map((bot) => [bot.id, bot]));
  const entries: SubagentEntry[] = [];

  // Live handoffs first: a row on the parent's thread means the delegation is
  // still outstanding, whatever the child's thread looks like.
  for (const bot of bots) {
    for (const task of entryThreads(bot)) {
      for (const row of task.awaiting ?? []) {
        const status = AWAITING_STATUS[row.status];
        if (!status) continue;
        entries.push({
          key: `live:${bot.id}:${task.threadId}:${row.botId}`,
          parentBotId: bot.id,
          parentName: bot.name,
          childBotId: row.botId,
          childName: row.name,
          parentThreadId: task.threadId,
          title: row.preview?.trim() || undefined,
          preview: row.preview,
          status,
          needsPerson: status === "waiting",
        });
      }
    }
  }

  // Spawned threads: the receiving side of every delegation. A thread whose
  // opener still has a live row above is the same delegation — enrich that row
  // with the thread id instead of listing it twice.
  for (const child of bots) {
    for (const task of child.tasks ?? []) {
      const opener = task.openedBy;
      if (!opener || task.routineRunId) continue;
      const status = spawnedStatus(task);
      const updatedAt = task.updatedAt ?? task.createdAt;
      const live = entries.find((entry) =>
        entry.parentBotId === opener.botId && entry.childBotId === child.id &&
        (entry.threadId === undefined || entry.threadId === task.threadId) &&
        SUBAGENT_ACTIVE_STATUSES.includes(entry.status));
      if (live) {
        live.threadId ??= task.threadId;
        live.title ??= task.title;
        live.updatedAt = updatedAt || live.updatedAt;
        live.needsPerson = live.needsPerson || status === "waiting";
        continue;
      }
      if (!SUBAGENT_ACTIVE_STATUSES.includes(status) && now - (updatedAt ?? 0) > SUBAGENT_RECENT_MS) continue;
      entries.push({
        key: `thread:${child.id}:${task.threadId}`,
        parentBotId: opener.botId,
        parentName: opener.name,
        childBotId: child.id,
        childName: child.name,
        threadId: task.threadId,
        title: task.title,
        preview: task.title,
        status,
        updatedAt: updatedAt || undefined,
        needsPerson: status === "waiting",
      });
    }
  }

  const rank = (status: SubagentStatus) => SUBAGENT_ACTIVE_STATUSES.indexOf(status);
  const groups = new Map<string, SubagentGroup>();
  for (const entry of entries) {
    const parent = byId.get(entry.parentBotId);
    if (!parent) continue;
    let group = groups.get(parent.id);
    if (!group) {
      group = { parent, active: 0, entries: [] };
      groups.set(parent.id, group);
    }
    group.entries.push(entry);
    if (SUBAGENT_ACTIVE_STATUSES.includes(entry.status)) group.active += 1;
  }
  for (const group of groups.values()) {
    group.entries.sort((a, b) => {
      const aActive = SUBAGENT_ACTIVE_STATUSES.includes(a.status);
      const bActive = SUBAGENT_ACTIVE_STATUSES.includes(b.status);
      if (aActive !== bActive) return aActive ? -1 : 1;
      if (aActive) {
        const byStatus = rank(a.status) - rank(b.status);
        if (byStatus) return byStatus;
      }
      return (b.updatedAt ?? 0) - (a.updatedAt ?? 0);
    });
  }
  return [...groups.values()].sort((a, b) => b.active - a.active || a.parent.name.localeCompare(b.parent.name));
}

/** Active delegations one parent bot spawned; the sidebar badge count. Same
 * derivation as the dock so badge and panel never disagree. */
export function activeSubagentCount(bots: readonly Bot[], botId: string, now = Date.now()): number {
  return collectSubagentGroups(bots, now).find((group) => group.parent.id === botId)?.active ?? 0;
}
