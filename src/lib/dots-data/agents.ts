// Agents (bots) and channels (groups) for the dots surfaces. One roster call,
// GET /api/bots?messages=0, carries every visible agent with its tasks and every channel —
// message bodies stay out (`messages=0`), so this is the cheap "who exists and what are they
// doing" read the agent list, task board and channel rail all share.
import type { WireBot, WireGroup, WireTask, GroupTask } from "../../../shared/wire.ts";
import { dotsApi, invalidShape } from "./errors";

export interface AgentRoster {
  bots: WireBot[];
  groups: WireGroup[];
}

interface RosterAnswer {
  bots?: unknown;
  groups?: unknown;
}

export async function fetchAgentRoster(): Promise<AgentRoster> {
  const answer = await dotsApi<RosterAnswer>("/api/bots?messages=0");
  if (!Array.isArray(answer?.bots) || !Array.isArray(answer?.groups)) throw invalidShape("agent roster");
  return { bots: answer.bots as WireBot[], groups: answer.groups as WireGroup[] };
}

export function agentById(roster: AgentRoster, botId: string): WireBot | undefined {
  return roster.bots.find((bot) => bot.id === botId);
}

/** An agent's conversation threads, newest first as the server projects them. */
export function agentThreads(bot: WireBot): WireTask[] {
  return bot.tasks ?? [];
}

/** A channel's threads. DM channels are single-threaded and may carry no `tasks` list. */
export function channelThreads(group: WireGroup): GroupTask[] {
  if (group.tasks && group.tasks.length > 0) return group.tasks;
  return [{
    threadId: group.threadId,
    title: group.name,
    createdAt: group.createdAt,
    ...(group.pinnedMessageId ? { pinnedMessageId: group.pinnedMessageId } : {}),
    ...(typeof group.archivedAt === "number" ? { archivedAt: group.archivedAt } : {}),
    ...(typeof group.turnTimeoutMinutes === "number" ? { turnTimeoutMinutes: group.turnTimeoutMinutes } : {}),
    ...(group.working ? { working: true } : {}),
    ...(group.busyBotId ? { busyBotId: group.busyBotId } : {}),
  }];
}

export interface NewAgentThread {
  title?: string;
  projectId?: string;
  /** "ask" | "full"; the server refuses "full" outside the shared-workspace policy. */
  approvalMode?: "ask" | "full";
}

/** POST /api/bots/:botId/tasks — opens a new thread on the agent and returns the refreshed bot + the task. */
export async function createAgentThread(botId: string, input: NewAgentThread = {}): Promise<{ bot: WireBot; task: WireTask }> {
  const answer = await dotsApi<{ bot?: WireBot; task?: WireTask }>(
    `/api/bots/${encodeURIComponent(botId)}/tasks`,
    { method: "POST", body: JSON.stringify(input) },
  );
  if (!answer?.bot || !answer.task) throw invalidShape("new thread");
  return { bot: answer.bot, task: answer.task };
}
