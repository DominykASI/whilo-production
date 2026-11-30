// Conversation threads: paged message reads, thread switching and read markers.
// Reads go through GET /api/threads/:threadId/messages; switching goes through the same
// POST the sidebar uses, so the server's visibility and busy rules apply unchanged.
import type { Message } from "@/state/store";
import type { WireBot, WireGroup } from "../../../shared/wire.ts";
import { dotsApi, invalidShape } from "./errors";

export interface ThreadMessagePage {
  messages: Message[];
  hasMore: boolean;
  activeLeafId: string | null;
}

export interface ThreadMessagesQuery {
  /** Page size; the server defaults when absent. */
  limit?: number;
  /** Cursor: the id of the oldest loaded message, for the next-older page. */
  before?: string;
  /** Jump to the page around a message id instead of the tail. */
  around?: string;
}

interface MessagesAnswer {
  messages?: unknown;
  hasMore?: unknown;
  activeLeafId?: unknown;
}

export async function fetchThreadMessages(threadId: string, query: ThreadMessagesQuery = {}): Promise<ThreadMessagePage> {
  const params = new URLSearchParams();
  if (query.limit !== undefined) params.set("limit", String(query.limit));
  if (query.before) params.set("before", query.before);
  if (query.around) params.set("around", query.around);
  const suffix = params.size ? `?${params}` : "";
  const answer = await dotsApi<MessagesAnswer>(`/api/threads/${encodeURIComponent(threadId)}/messages${suffix}`);
  if (!Array.isArray(answer?.messages)) throw invalidShape("thread messages");
  return {
    messages: answer.messages as Message[],
    hasMore: answer.hasMore === true,
    activeLeafId: typeof answer.activeLeafId === "string" ? answer.activeLeafId : null,
  };
}

/** Marks a bot thread read up to its current tail. */
export async function markAgentThreadRead(botId: string, threadId: string): Promise<void> {
  await dotsApi(`/api/bots/${encodeURIComponent(botId)}/read`, { method: "POST", body: JSON.stringify({ threadId }) });
}

/** Marks a channel read. */
export async function markChannelRead(groupId: string): Promise<void> {
  await dotsApi(`/api/groups/${encodeURIComponent(groupId)}/read`, { method: "POST" });
}

/** Selects an agent's thread (navigation only — a running turn keeps its own thread). `messages=0`
 * asks for settings only; a positive count tails that many messages. */
export async function openAgentThread(botId: string, threadId: string, messages = 0): Promise<{ bot: WireBot }> {
  const answer = await dotsApi<{ bot?: WireBot }>(
    `/api/bots/${encodeURIComponent(botId)}/tasks/${encodeURIComponent(threadId)}?messages=${messages}`,
    { method: "POST" },
  );
  if (!answer?.bot) throw invalidShape("agent thread");
  return { bot: answer.bot };
}

/** Selects a channel's thread; same contract as openAgentThread. */
export async function openChannelThread(groupId: string, threadId: string, messages = 0): Promise<{ group: WireGroup }> {
  const answer = await dotsApi<{ group?: WireGroup }>(
    `/api/groups/${encodeURIComponent(groupId)}/tasks/${encodeURIComponent(threadId)}?messages=${messages}`,
    { method: "POST" },
  );
  if (!answer?.group) throw invalidShape("channel thread");
  return { group: answer.group };
}
