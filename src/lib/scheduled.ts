// Scheduled ("send later") messages, client side: the /api/scheduled-messages calls and the datetime-local
// conversions the picker needs. The rules live in shared/scheduled.ts; this is the app's door to them.

import { api } from "@/state/api";
import {
  dueScheduledMessages,
  isScheduledMessageStatus,
  isScheduledSendAt,
  SCHEDULED_MESSAGE_MAX_AHEAD_MS,
} from "../../shared/scheduled";
import type { ScheduledMessage } from "../../shared/wire";

export type { ScheduledMessage } from "../../shared/wire";
export { dueScheduledMessages, isScheduledMessageStatus, isScheduledSendAt, SCHEDULED_MESSAGE_MAX_AHEAD_MS };

export interface ScheduleMessageInput {
  kind: "bot" | "group";
  botId?: string;
  groupId?: string;
  threadId?: string;
  text: string;
  sendAt: number;
  replyToId?: string;
  mentions?: string[];
}

type Request = (path: string, init?: RequestInit) => Promise<any>;

export async function listScheduledMessages(request: Request = api): Promise<ScheduledMessage[]> {
  const body = await request("/api/scheduled-messages");
  return Array.isArray(body?.scheduledMessages) ? body.scheduledMessages : [];
}

export async function scheduleMessage(input: ScheduleMessageInput, request: Request = api): Promise<ScheduledMessage> {
  const body = await request("/api/scheduled-messages", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return body.scheduledMessage;
}

export async function cancelScheduledMessage(id: string, request: Request = api): Promise<ScheduledMessage> {
  const body = await request(`/api/scheduled-messages/${encodeURIComponent(id)}`, { method: "DELETE" });
  return body.scheduledMessage;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** The `YYYY-MM-DDTHH:mm` a datetime-local input shows for `ms`, in the person's own time zone. */
export function scheduleDateTimeLocalValue(ms: number): string {
  const date = new Date(ms);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** The epoch ms a datetime-local input's value means, or null when it is not a date-time. */
export function parseScheduleDateTimeLocal(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value.trim())) return null;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

/** The soonest a picker may offer: one minute out, so "now" is never a valid scheduled time. */
export function earliestScheduleMs(now: number): number {
  return now + 60_000;
}
