import type { Bot, Message, Task } from "@/state/store";
import { isWithdrawn } from "@/lib/message-withdrawal";
import { TASK_SEED_CHARS, taskSeedFrom, taskTitleFrom } from "@/lib/task-from-message";

/**
 * Side threads are the bot's task threads (`bot.tasks`) other than its main
 * one. The wire already carries everything a list needs — title, unread,
 * busy/activity, archivedAt — so this module only decides which rows are side
 * threads, what state dot they show, and what text a branch seeds with.
 */

export type SideThreadState = "waiting" | "working" | "unread" | "idle";

export interface SideThreadSeed {
  title: string;
  seed: string;
}

const isRoutineRun = (task: Pick<Task, "routineRunId">): boolean => task.routineRunId !== undefined;

/** The open, non-routine task created first — the same fallback the server's
 * `mainThread` uses when no main thread was chosen and nobody asked in one. */
function oldestOpenThreadId(tasks: readonly Task[]): string | undefined {
  const open = tasks.filter((task) => !isRoutineRun(task) && task.archivedAt === undefined);
  return open.reduce<Task | undefined>(
    (oldest, task) => (!oldest || task.createdAt < oldest.createdAt ? task : oldest),
    undefined,
  )?.threadId;
}

/** The bot's main thread: the person's chosen `mainThreadId` when the wire
 * carries one, else the oldest open conversation, else whatever is selected. */
export function mainSideThreadId(bot: Pick<Bot, "mainThreadId" | "threadId" | "tasks">): string | undefined {
  if (bot.mainThreadId) return bot.mainThreadId;
  return oldestOpenThreadId(bot.tasks ?? []) ?? bot.threadId;
}

/** Every conversation of the bot that is not its main thread. Routine-run
 * threads are detached executions, not side threads a person branches into. */
export function sideThreadsOf(bot: Pick<Bot, "mainThreadId" | "threadId" | "tasks">): Task[] {
  const main = mainSideThreadId(bot);
  return (bot.tasks ?? []).filter((task) => task.threadId !== main && !isRoutineRun(task));
}

/** Whether the bot is showing a side thread rather than its main one. */
export function viewingSideThread(bot: Pick<Bot, "mainThreadId" | "threadId" | "tasks"> | undefined): boolean {
  if (!bot) return false;
  const main = mainSideThreadId(bot);
  return bot.threadId !== main && sideThreadsOf(bot).some((task) => task.threadId === bot.threadId);
}

/** The attention dot a side-thread row shows, in the sidebar's rank order:
 * waiting on the person, then working, then unread, then idle. */
export function sideThreadState(
  task: Pick<Task, "activity" | "busy" | "unread" | "waitingForTeammates"> & { queued?: boolean },
): SideThreadState {
  if (task.activity === "waiting-on-you") return "waiting";
  if (task.busy || task.activity === "working" || task.waitingForTeammates) return "working";
  if (task.unread || task.queued) return "unread";
  return "idle";
}

/** Sort for lists: attention states first (waiting, working, unread), then
 * newest activity first inside each state. */
export function sortSideThreads(tasks: readonly Task[]): Task[] {
  const rank: Record<SideThreadState, number> = { waiting: 0, working: 1, unread: 2, idle: 3 };
  const recency = (task: Task) => task.updatedAt ?? task.createdAt;
  return [...tasks]
    .map((task, index) => ({ task, index }))
    .sort((a, b) => {
      const byState = rank[sideThreadState(a.task)] - rank[sideThreadState(b.task)];
      if (byState !== 0) return byState;
      return recency(b.task) - recency(a.task) || a.index - b.index;
    })
    .map((entry) => entry.task);
}

/** A message can seed a side thread when it carries something to say and the
 * viewer may write (remote clients never branch, as with channel tasks). */
export function canBranchIntoSideThread(message: Message, opts: { remote: boolean }): boolean {
  if (opts.remote || isWithdrawn(message)) return false;
  if (message.id.startsWith("optimistic-")) return false;
  return Boolean((message.text ?? "").trim() || message.attachments?.length);
}

/** Who said the branched message, for the seed's attribution line. */
export function sideThreadAuthor(message: Message, botName: string, youLabel: string): string {
  if (message.role === "user") return youLabel;
  return message.from?.name?.trim() || botName || youLabel;
}

/** Title and first message for the side thread a message branches into: the
 * same quotable record the channel's "start a task" flow seeds with. */
export function sideThreadSeed(message: Message, botName: string, youLabel: string): SideThreadSeed {
  const author = sideThreadAuthor(message, botName, youLabel);
  let seed = taskSeedFrom(message, author);
  if (!seed && message.attachments?.length) {
    seed = `${author} shared an attachment.\n\n`;
  }
  if (seed.length > TASK_SEED_CHARS + 200) seed = `${seed.slice(0, TASK_SEED_CHARS + 200)}…`;
  return { title: taskTitleFrom(message), seed };
}
