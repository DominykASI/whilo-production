// The channel audit log: who created, changed or deleted a room, as one NDJSON file per UTC month under
// <data>/audit, 0600, pruned by the decision log's retention window. Values pass through the admin log's
// scrubber, so a credential typed into a bulletin never lands here; a bulletin's text itself is kept out —
// only its length and digest are.
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { appendFile, mkdir } from "node:fs/promises";
import { basename, join } from "node:path";

import { auditValues } from "./admin-activity.ts";
import { boundRetentionDays, pruneMonthFiles } from "./decision-log.ts";
import { PASS, type RouteHandler } from "./routes/table.ts";
import { parseUsageRange } from "./usage-ledger.ts";

export const CHANNEL_AUDIT_ACTIONS = ["channel.create", "channel.update", "channel.delete"] as const;
export type ChannelAuditAction = typeof CHANNEL_AUDIT_ACTIONS[number];

export interface ChannelAuditRow {
  at: string;
  /** Who, as the admin log names them; a Chief's own room tool records the bot's name with `via: "bot"`. */
  actor: string;
  via?: "bot";
  action: ChannelAuditAction;
  groupId: string;
  name?: string;
  /** The fields that changed, for `channel.update`. */
  changed?: string[];
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

export interface ChannelAuditWrite {
  actor?: string | null;
  via?: "bot";
  action: ChannelAuditAction;
  groupId: string;
  name?: string;
  changed?: string[];
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

const DIR = "audit";
const MONTH_FILE = /^(\d{4})-(\d{2})\.ndjson$/;
const PRUNE_EVERY_MS = 60 * 60_000;
const writeQueues = new Map<string, Promise<void>>();
const lastPrune = new Map<string, number>();

const actorScope = new AsyncLocalStorage<string | null>();

/** Set for every request beside the admin audit's own scope, so a kept-alive connection never inherits one. */
export function noteAuditActor(actor: string | null): void {
  actorScope.enterWith(actor);
}

export function currentAuditActor(): string | null {
  return actorScope.getStore() ?? null;
}

export function auditFileFor(dataDir: string, at: Date): string {
  return join(dataDir, DIR, `${at.toISOString().slice(0, 7)}.ndjson`);
}

async function writeRow(dataDir: string, row: ChannelAuditRow): Promise<void> {
  const at = new Date(row.at);
  await mkdir(join(dataDir, DIR), { recursive: true, mode: 0o700 });
  await appendFile(auditFileFor(dataDir, at), JSON.stringify(row) + "\n", { mode: 0o600 });
  if (at.getTime() - (lastPrune.get(dataDir) ?? 0) >= PRUNE_EVERY_MS) {
    lastPrune.set(dataDir, at.getTime());
    await pruneMonthFiles(join(dataDir, DIR), boundRetentionDays(), at);
  }
}

/** A room's bulletin is free text: the log keeps that it changed, never what it says. */
export function textDigest(value: unknown): { length: number; sha256: string } {
  const text = String(value ?? "");
  return { length: text.length, sha256: createHash("sha256").update(text).digest("hex").slice(0, 12) };
}

/** Fire-and-forget like the admin log: a full disk must not undo a room change that already took effect. */
export function recordChannelAudit(dataDir: string, write: ChannelAuditWrite): void {
  const actor = write.actor ?? currentAuditActor();
  if (!actor) return;
  const record: ChannelAuditRow = {
    at: new Date().toISOString(),
    actor,
    ...(write.via ? { via: write.via } : {}),
    action: write.action,
    groupId: write.groupId,
    ...(write.name ? { name: write.name } : {}),
    ...(write.changed?.length ? { changed: [...write.changed] } : {}),
    ...(write.before ? { before: auditValues(write.before) } : {}),
    ...(write.after ? { after: auditValues(write.after) } : {}),
  };
  const previous = writeQueues.get(dataDir) ?? Promise.resolve();
  const queued = previous.then(() => writeRow(dataDir, record)).catch(() => {
  });
  writeQueues.set(dataDir, queued);
  void queued.finally(() => {
    if (writeQueues.get(dataDir) === queued) writeQueues.delete(dataDir);
  });
}

export async function flushAuditLog(dataDir: string): Promise<void> {
  await writeQueues.get(dataDir);
}

export async function pruneAuditLog(dataDir: string, days = boundRetentionDays(), now = new Date()): Promise<string[]> {
  return pruneMonthFiles(join(dataDir, DIR), days, now);
}

const isRow = (value: unknown): value is ChannelAuditRow =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as ChannelAuditRow).at === "string" &&
  typeof (value as ChannelAuditRow).actor === "string" &&
  typeof (value as ChannelAuditRow).action === "string" &&
  typeof (value as ChannelAuditRow).groupId === "string";

function readRows(path: string): ChannelAuditRow[] {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    return [];
  }
  const rows: ChannelAuditRow[] = [];
  for (const line of text.split("\n")) {
    if (!line) continue;
    try {
      const value: unknown = JSON.parse(line);
      if (isRow(value)) rows.push(value);
    } catch {
    }
  }
  return rows;
}

export function readAuditRange(dataDir: string, range: { from: Date; to: Date }): ChannelAuditRow[] {
  let months: string[] = [];
  try {
    months = readdirSync(join(dataDir, DIR)).filter((name) => MONTH_FILE.test(name)).sort();
  } catch {
    return [];
  }
  const first = range.from.toISOString().slice(0, 7);
  const last = range.to.toISOString().slice(0, 7);
  const from = range.from.getTime();
  const to = range.to.getTime();
  const rows: ChannelAuditRow[] = [];
  for (const name of months) {
    const month = basename(name, ".ndjson");
    if (month < first || month > last) continue;
    for (const row of readRows(join(dataDir, DIR, name))) {
      const at = Date.parse(row.at);
      if (at >= from && at <= to) rows.push(row);
    }
  }
  return rows.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}

const ACTION_FILTER = new Set<string>(CHANNEL_AUDIT_ACTIONS);

/** `client` sessions never reach this: request-auth's allow list is default-deny and `/api/audit` is not on it. */
export function createAuditRoutes(deps: { dataDir: string }): RouteHandler {
  const { dataDir } = deps;
  return async ({ res, url, path, method, json }) => {
    if (method !== "GET" || path !== "/api/audit") return PASS;
    const range = parseUsageRange(url.searchParams.get("from"), url.searchParams.get("to"));
    if (!range) return json(res, 400, { error: "from and to must be dates (YYYY-MM-DD), from no later than to, at most a year apart" });
    const action = url.searchParams.get("action");
    if (action !== null && !ACTION_FILTER.has(action)) {
      return json(res, 400, { error: `action must be one of ${CHANNEL_AUDIT_ACTIONS.join(", ")}` });
    }
    const rawLimit = Number(url.searchParams.get("limit") ?? 500);
    const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 5_000) : 500;
    const rows = readAuditRange(dataDir, range).filter((row) => !action || row.action === action);
    res.setHeader("cache-control", "no-store");
    return json(res, 200, {
      entries: rows.slice(0, limit),
      total: rows.length,
      from: range.from.toISOString(),
      to: range.to.toISOString(),
      retentionDays: boundRetentionDays(),
    });
  };
}
