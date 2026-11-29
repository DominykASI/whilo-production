// Scheduled ("send later") messages: the record store, the /api/scheduled-messages routes and the sweep that
// delivers what is due. Delivery itself is not here — index.ts hands the sweep the same send functions a live
// message takes (acceptDirectSend for a bot thread, startGroupTurn for a room), so a late message notifies,
// queues and attributes exactly like one sent on time.

import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";

import { writeFileAtomic } from "./atomic.ts";
import { messageTextRefusal } from "./message-text.ts";
import type { RequestAuth } from "./request-auth.ts";
import type { BotRecord, GroupRecord } from "./store.ts";
import { PASS, type RouteContext, type RouteHandler } from "./routes/table.ts";
import type { UsageTrigger } from "./usage-ledger.ts";
import {
  dueScheduledMessages,
  isScheduledMessageStatus,
  isScheduledSendAt,
  SCHEDULED_MESSAGE_MAX_ATTEMPTS,
} from "../shared/scheduled.ts";
import { parseMentionPicks } from "../shared/room-mentions.ts";
import type {
  ResolvedSender,
  ScheduledMessage,
  ScheduledMessageKind,
  ScheduledMessageTrigger,
} from "../shared/wire.ts";

/** Terminal records are kept this long for the panel's history, then dropped on the next write. */
const TERMINAL_KEEP_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_RECORDS = 1_000;
const MAX_PENDING = 200;
const ID = /^[\w-]+$/;

export interface ScheduledMessageStore {
  /** Every stored record, unsorted. */
  list(): ScheduledMessage[];
  /** Pending records with `sendAt <= now`, oldest send first. */
  due(now: number): ScheduledMessage[];
  add(fields: ScheduledMessageDraft): ScheduledMessage;
  /** pending → canceled; returns the record, or undefined when there is none or it already settled. */
  cancel(id: string): ScheduledMessage | undefined;
  markSent(id: string, at: number): void;
  /** Counts a failed delivery; the record stays pending until the sweep gives up on it. */
  noteFailure(id: string): ScheduledMessage | undefined;
}

/** What POST /api/scheduled-messages resolves to before the store sees it. */
export interface ScheduledMessageDraft {
  kind: ScheduledMessageKind;
  botId?: string;
  groupId?: string;
  threadId: string;
  text: string;
  replyToId?: string;
  mentions?: string[];
  sendAt: number;
  createdBy: string;
  sender?: ResolvedSender;
  trigger?: ScheduledMessageTrigger;
}

interface ScheduledFile {
  version: 1;
  messages: ScheduledMessage[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function sanitize(raw: unknown): ScheduledMessage | null {
  if (!isRecord(raw)) return null;
  const { id, kind, botId, groupId, threadId, text, replyToId, mentions, sendAt, status, createdBy, createdAt, sentAt, attempts, sender, trigger } = raw;
  if (typeof id !== "string" || !ID.test(id)) return null;
  if (kind !== "bot" && kind !== "group") return null;
  if (typeof threadId !== "string" || !ID.test(threadId)) return null;
  if (typeof text !== "string" || !text.trim()) return null;
  if (typeof sendAt !== "number" || !Number.isFinite(sendAt)) return null;
  if (!isScheduledMessageStatus(status)) return null;
  if (typeof createdBy !== "string" || !createdBy) return null;
  if (typeof createdAt !== "number" || !Number.isFinite(createdAt)) return null;
  const record: ScheduledMessage = {
    id, kind, threadId, text, sendAt, status, createdBy, createdAt,
    ...(typeof botId === "string" ? { botId } : {}),
    ...(typeof groupId === "string" ? { groupId } : {}),
    ...(typeof replyToId === "string" ? { replyToId } : {}),
    ...(Array.isArray(mentions) && mentions.every((m) => typeof m === "string") ? { mentions: mentions as string[] } : {}),
    ...(typeof sentAt === "number" ? { sentAt } : {}),
    ...(typeof attempts === "number" ? { attempts } : {}),
    ...(isRecord(sender) && typeof sender.name === "string"
      ? { sender: { name: sender.name, ...(typeof sender.id === "string" ? { id: sender.id } : {}) } }
      : {}),
    ...(isRecord(trigger) && (trigger.kind === "user" || trigger.kind === "owner")
      ? { trigger: trigger as ScheduledMessageTrigger }
      : {}),
  };
  return record;
}

/** A JSON file of scheduled messages, written atomically on every change. A missing or torn file reads as empty. */
export function createScheduledMessageStore(options: { file: string; now?: () => number }): ScheduledMessageStore {
  const { file } = options;
  const now = options.now ?? (() => Date.now());
  let messages: ScheduledMessage[] | null = null;

  const load = (): ScheduledMessage[] => {
    if (messages) return messages;
    messages = [];
    try {
      if (existsSync(file)) {
        const parsed = JSON.parse(readFileSync(file, "utf8")) as Partial<ScheduledFile>;
        if (parsed && Array.isArray(parsed.messages)) {
          messages = parsed.messages.map(sanitize).filter((m): m is ScheduledMessage => m !== null);
        }
      }
    } catch {
      messages = [];
    }
    return messages;
  };

  const persist = () => {
    const at = now();
    // Terminal records age out; pending ones are never dropped to make room.
    let kept = load().filter((m) =>
      m.status === "pending" || (m.sentAt ?? m.createdAt) > at - TERMINAL_KEEP_MS);
    if (kept.length > MAX_RECORDS) {
      const overflow = kept.length - MAX_RECORDS;
      const terminal = kept
        .filter((m) => m.status !== "pending")
        .sort((a, b) => (a.sentAt ?? a.createdAt) - (b.sentAt ?? b.createdAt));
      const drop = new Set(terminal.slice(0, overflow).map((m) => m.id));
      kept = kept.filter((m) => !drop.has(m.id));
    }
    messages = kept;
    mkdirSync(dirname(file), { recursive: true });
    writeFileAtomic(file, JSON.stringify({ version: 1, messages } satisfies ScheduledFile));
  };

  const find = (id: string) => load().find((m) => m.id === id);

  return {
    list: () => [...load()],
    due: (at) => dueScheduledMessages(load(), at),
    add(fields) {
      const record: ScheduledMessage = {
        id: randomUUID(),
        status: "pending",
        createdAt: now(),
        ...fields,
      };
      load().push(record);
      persist();
      return record;
    },
    cancel(id) {
      const record = find(id);
      if (!record || record.status !== "pending") return undefined;
      record.status = "canceled";
      persist();
      return record;
    },
    markSent(id, at) {
      const record = find(id);
      if (!record || record.status !== "pending") return;
      record.status = "sent";
      record.sentAt = at;
      persist();
    },
    noteFailure(id) {
      const record = find(id);
      if (!record || record.status !== "pending") return undefined;
      record.attempts = (record.attempts ?? 0) + 1;
      persist();
      return record;
    },
  };
}

/** The target half of a draft: everything resolveScheduledTarget proves, before who/when bookkeeping is added. */
export interface ScheduledTargetFields {
  kind: ScheduledMessageKind;
  botId?: string;
  groupId?: string;
  threadId: string;
  text: string;
  replyToId?: string;
  mentions?: string[];
  sendAt: number;
}

export type ScheduledTargetResolution =
  | { ok: true; fields: ScheduledTargetFields }
  | { ok: false; status: number; error: string };

export interface ScheduledTargetDeps {
  group(id: string): GroupRecord | undefined;
  groupTaskByThread(groupId: string, threadId: string): unknown;
  bot(id: string): BotRecord | null | undefined;
  botByThread(threadId: string): BotRecord | null | undefined;
  taskByThread(botId: string, threadId: string): unknown;
  /** Whether this caller may see the conversation the message will land in. */
  sees(auth: RequestAuth, threadId: string): boolean;
  /** The refusal a room send would get (archived, denied post), or null. */
  groupSendRefusal(auth: RequestAuth, group: GroupRecord): { status: number; error: string } | null;
  /** The refusal a bot-thread send would get (a guest's cloud thread), or null. */
  threadSendRefusal(auth: RequestAuth, threadId: string): string | null;
}

/**
 * Resolve POST /api/scheduled-messages's body to a target the sweep can deliver to, with the same refusals a
 * send made now would get. `now` is only used to keep this function honest about the clock it validates against.
 */
export function resolveScheduledTarget(
  deps: ScheduledTargetDeps,
  auth: RequestAuth,
  body: unknown,
  now: number,
): ScheduledTargetResolution {
  const fail = (status: number, error: string): ScheduledTargetResolution => ({ ok: false, status, error });
  if (!isRecord(body)) return fail(400, "body must be a JSON object");
  const textRefused = messageTextRefusal(body.text);
  if (textRefused) return fail(400, textRefused);
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text) return fail(400, "text required");
  if (!isScheduledSendAt(body.sendAt, now)) {
    return fail(400, "sendAt must be a time in the future");
  }
  const replyToId = typeof body.replyToId === "string" && ID.test(body.replyToId) ? body.replyToId : undefined;
  const mentions = parseMentionPicks(body.mentions);
  if (mentions === null) return fail(400, "mentions must be a list of up to 20 bot ids");
  const threadId = typeof body.threadId === "string" && ID.test(body.threadId) ? body.threadId : undefined;
  const groupId = typeof body.groupId === "string" && ID.test(body.groupId) ? body.groupId : undefined;
  const botId = typeof body.botId === "string" && ID.test(body.botId) ? body.botId : undefined;
  if (groupId && botId) return fail(400, "name a channel or a bot, not both");

  if (groupId) {
    const group = deps.group(groupId);
    if (!group) return fail(404, "no such channel");
    const target = threadId ?? group.threadId;
    const owns = target === group.threadId || Boolean(deps.groupTaskByThread(group.id, target));
    if (!owns) return fail(404, "no such room task");
    if (!deps.sees(auth, target)) return fail(404, "no such room task");
    const refused = deps.groupSendRefusal(auth, group);
    if (refused) return fail(refused.status, refused.error);
    return {
      ok: true,
      fields: {
        kind: "group", groupId: group.id, threadId: target, text, sendAt: body.sendAt,
        ...(replyToId ? { replyToId } : {}), ...(mentions?.length ? { mentions } : {}),
      },
    };
  }

  const bot = botId ? deps.bot(botId) : threadId ? deps.botByThread(threadId) : undefined;
  if (!bot) return fail(404, "no such bot");
  const target = threadId ?? bot.threadId;
  if (!deps.taskByThread(bot.id, target)) return fail(404, "no such conversation");
  if (!deps.sees(auth, target)) return fail(404, "no such conversation");
  const refused = deps.threadSendRefusal(auth, target);
  if (refused) return fail(403, refused);
  return {
    ok: true,
    fields: {
      kind: "bot", botId: bot.id, threadId: target, text, sendAt: body.sendAt,
      ...(replyToId ? { replyToId } : {}), ...(mentions?.length ? { mentions } : {}),
    },
  };
}

export interface ScheduledMessageRouteDeps extends ScheduledTargetDeps {
  scheduled: ScheduledMessageStore;
  now(): number;
  actorKey(auth: RequestAuth): string;
  sender(auth: RequestAuth): ResolvedSender | undefined;
  trigger(auth: RequestAuth): ScheduledMessageTrigger;
}

/** /api/scheduled-messages: list, schedule and cancel. Runs inside the authenticated route table. */
export function createScheduledMessageRoutes(deps: ScheduledMessageRouteDeps): RouteHandler {
  return async ({ req, res, path, method, auth, json, readBody }: RouteContext) => {
    if (path !== "/api/scheduled-messages" && !/^\/api\/scheduled-messages\/[\w-]+$/.test(path)) return PASS;

    if (method === "GET" && path === "/api/scheduled-messages") {
      const records = deps.scheduled.list()
        .filter((record) => deps.sees(auth, record.threadId))
        .sort((a, b) => a.sendAt - b.sendAt || a.createdAt - b.createdAt);
      return json(res, 200, { scheduledMessages: records });
    }

    if (method === "POST" && path === "/api/scheduled-messages") {
      const body = await readBody(req);
      const resolved = resolveScheduledTarget(deps, auth, body, deps.now());
      if (!resolved.ok) return json(res, resolved.status, { error: resolved.error });
      const pending = deps.scheduled.list().filter((record) => record.status === "pending").length;
      if (pending >= MAX_PENDING) return json(res, 429, { error: "too many scheduled messages" });
      const sender = deps.sender(auth);
      const record = deps.scheduled.add({
        ...resolved.fields,
        createdBy: deps.actorKey(auth),
        ...(sender ? { sender } : {}),
        trigger: deps.trigger(auth),
      });
      return json(res, 201, { scheduledMessage: record });
    }

    const m = path.match(/^\/api\/scheduled-messages\/([\w-]+)$/);
    if (m && method === "DELETE") {
      const record = deps.scheduled.list().find((candidate) => candidate.id === m[1]);
      if (!record || !deps.sees(auth, record.threadId)) return json(res, 404, { error: "no such scheduled message" });
      const own = record.createdBy === deps.actorKey(auth) || auth.scopes.includes("admin");
      if (!own) return json(res, 403, { error: "only whoever scheduled it, or an admin, can cancel it" });
      const canceled = deps.scheduled.cancel(record.id);
      if (!canceled) return json(res, 409, { error: "this scheduled message already went out" });
      return json(res, 200, { scheduledMessage: canceled });
    }

    return json(res, 405, { error: "method not allowed" });
  };
}

export interface ScheduledSweepDeps {
  scheduled: ScheduledMessageStore;
  /** Sends one due record through the live send path. "sent" marks it sent; "drop" cancels it (its target is gone). */
  deliver(record: ScheduledMessage): Promise<"sent" | "drop">;
  now(): number;
  maxAttempts?: number;
}

/**
 * Delivers every pending record whose sendAt has passed, oldest first. A record whose delivery throws stays
 * pending and is retried on the next tick until `maxAttempts`, then canceled — a permanently failing record must
 * not retry forever.
 */
export function createScheduledMessageSweep(deps: ScheduledSweepDeps): {
  tick(): Promise<void>;
  start(intervalMs?: number): void;
  stop(): void;
} {
  const maxAttempts = deps.maxAttempts ?? SCHEDULED_MESSAGE_MAX_ATTEMPTS;
  let timer: ReturnType<typeof setInterval> | null = null;
  let ticking = false;

  async function tick(): Promise<void> {
    if (ticking) return;
    ticking = true;
    try {
      for (const record of deps.scheduled.due(deps.now())) {
        try {
          const verdict = await deps.deliver(record);
          if (verdict === "drop") deps.scheduled.cancel(record.id);
          else deps.scheduled.markSent(record.id, deps.now());
        } catch {
          const failed = deps.scheduled.noteFailure(record.id);
          if (failed && (failed.attempts ?? 0) >= maxAttempts) deps.scheduled.cancel(record.id);
        }
      }
    } finally {
      ticking = false;
    }
  }

  return {
    tick,
    start(intervalMs = 30_000) {
      if (timer) return;
      timer = setInterval(() => void tick(), intervalMs);
      timer.unref?.();
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
  };
}

/** The stored trigger as the UsageTrigger the send paths take; only the two person kinds are ever stored. */
export function scheduledTriggerAsUsage(trigger: ScheduledMessageTrigger | undefined): UsageTrigger {
  if (trigger?.kind === "user") {
    return { kind: "user", ...(trigger.email ? { email: trigger.email } : {}), ...(trigger.label ? { label: trigger.label } : {}) };
  }
  return { kind: "owner", ...(trigger?.kind === "owner" && trigger.email ? { email: trigger.email } : {}) };
}

/** A live send's trigger narrowed to the two kinds a scheduled record stores (usageTriggerFor only makes those). */
export function scheduledTriggerOf(trigger: UsageTrigger): ScheduledMessageTrigger {
  if (trigger.kind === "user") {
    return { kind: "user", ...(trigger.email ? { email: trigger.email } : {}), ...(trigger.label ? { label: trigger.label } : {}) };
  }
  return { kind: "owner", ...(trigger.email ? { email: trigger.email } : {}) };
}
