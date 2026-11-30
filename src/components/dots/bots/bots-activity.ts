import type { Bot } from "@/state/store";
import { botShowsUnread } from "@/lib/bot-unread";
import { sidebarBotStatus } from "@/components/SidebarBotActivity";

/** What a bot card's status dot says, in the order openbot.run's rail resolves it: a wait on the person outranks
 * running work, which outranks a queued turn, which outranks an unread reply. Idle is the sparse case. */
export type BotCardStatus = "waiting" | "working" | "teammate" | "queued" | "unread" | "idle";

export function botCardStatus(bot: Bot, queued: Record<string, unknown[]>): BotCardStatus {
  const { waiting, working, teammateWait, queued: hasQueued } = sidebarBotStatus(bot, queued);
  if (waiting) return "waiting";
  if (working) return "working";
  if (teammateWait) return "teammate";
  if (hasQueued) return "queued";
  if (botShowsUnread(bot)) return "unread";
  return "idle";
}

/** When the bot last moved: the newest thread stamp or the newest message on the open conversation, whichever is later. */
export function botLastActivityAt(bot: Bot): number {
  let at = 0;
  for (const task of bot.tasks ?? []) {
    const stamp = task.updatedAt ?? task.createdAt ?? 0;
    if (stamp > at) at = stamp;
  }
  const last = bot.messages?.at(-1);
  if (last && last.at > at) at = last.at;
  return at;
}

export type BotCardFilter = "all" | "needsYou" | "working" | "unread";

export const BOT_CARD_FILTERS: readonly BotCardFilter[] = ["all", "needsYou", "working", "unread"];

export function botMatchesFilter(bot: Bot, queued: Record<string, unknown[]>, filter: BotCardFilter): boolean {
  if (filter === "all") return true;
  const status = botCardStatus(bot, queued);
  if (filter === "needsYou") return status === "waiting" || status === "teammate" || status === "queued";
  if (filter === "working") return status === "working";
  return status === "unread";
}

export function botMatchesQuery(bot: Bot, query: string): boolean {
  const term = query.trim().toLowerCase();
  if (!term) return true;
  return [bot.name, bot.title, bot.description].some((field) => field?.toLowerCase().includes(term));
}
