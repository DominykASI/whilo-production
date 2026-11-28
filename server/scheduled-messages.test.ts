import { createServer, type Server } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import { json, readBody } from "./harness/http.ts";
import type { RequestAuth } from "./request-auth.ts";
import type { BotRecord, GroupRecord } from "./store.ts";
import {
  createScheduledMessageRoutes,
  createScheduledMessageStore,
  createScheduledMessageSweep,
  resolveScheduledTarget,
  type ScheduledTargetDeps,
} from "./scheduled-messages.ts";
import { dispatchRoutes, type RouteHandler } from "./routes/table.ts";
import type { ScheduledMessage } from "../shared/wire.ts";

const NOW = 1_800_000_000_000;
const auth: RequestAuth = { kind: "loopback", scopes: ["admin", "client"] };

const dirs: string[] = [];
const servers: Server[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise((done) => server.close(done))));
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tempStore() {
  const dir = mkdtempSync(join(tmpdir(), "whilo-scheduled-"));
  dirs.push(dir);
  return createScheduledMessageStore({ file: join(dir, "scheduled-messages.json"), now: () => NOW });
}

describe("scheduled message store", () => {
  it("adds, lists, cancels and marks sent", () => {
    const store = tempStore();
    const record = store.add({
      kind: "bot", botId: "b1", threadId: "t1", text: "later", sendAt: NOW + 1000, createdBy: "p1",
    });
    expect(record.status).toBe("pending");
    expect(store.list()).toHaveLength(1);
    expect(store.due(NOW + 999)).toEqual([]);
    expect(store.due(NOW + 1000).map((m) => m.id)).toEqual([record.id]);
    store.markSent(record.id, NOW + 1000);
    expect(store.list()[0]).toMatchObject({ status: "sent", sentAt: NOW + 1000 });
    expect(store.due(NOW + 2000)).toEqual([]);
  });

  it("cancel only settles a pending record", () => {
    const store = tempStore();
    const record = store.add({ kind: "bot", botId: "b1", threadId: "t1", text: "x", sendAt: NOW + 1, createdBy: "p1" });
    expect(store.cancel("missing")).toBeUndefined();
    expect(store.cancel(record.id)?.status).toBe("canceled");
    expect(store.cancel(record.id)).toBeUndefined();
  });

  it("noteFailure counts attempts and survives a reload", () => {
    const dir = mkdtempSync(join(tmpdir(), "whilo-scheduled-"));
    dirs.push(dir);
    const file = join(dir, "scheduled-messages.json");
    const first = createScheduledMessageStore({ file, now: () => NOW });
    const record = first.add({ kind: "group", groupId: "g1", threadId: "gt", text: "hi", sendAt: NOW + 1, createdBy: "p1" });
    first.noteFailure(record.id);
    first.noteFailure(record.id);
    const second = createScheduledMessageStore({ file, now: () => NOW });
    expect(second.list()[0]).toMatchObject({ id: record.id, attempts: 2, status: "pending" });
  });
});

const group = (over: Partial<GroupRecord> = {}) => ({
  id: "g1", threadId: "gt1", dm: false, archivedAt: null, ...over,
}) as unknown as GroupRecord;
const bot = (over: Partial<BotRecord> = {}) => ({ id: "b1", threadId: "bt1", ...over }) as unknown as BotRecord;

function targetDeps(over: Partial<ScheduledTargetDeps> = {}): ScheduledTargetDeps {
  return {
    group: () => undefined,
    groupTaskByThread: () => undefined,
    bot: (id) => (id === "b1" ? bot() : undefined),
    botByThread: (threadId) => (threadId === "bt1" ? bot() : undefined),
    taskByThread: (botId, threadId) => (botId === "b1" && threadId === "bt1" ? { id: "task" } : undefined),
    sees: () => true,
    groupSendRefusal: () => null,
    threadSendRefusal: () => null,
    ...over,
  };
}

describe("resolveScheduledTarget", () => {
  const base = { text: "hello", sendAt: NOW + 60_000 };

  it("resolves a bot's main thread", () => {
    const out = resolveScheduledTarget(targetDeps(), auth, { ...base, botId: "b1" }, NOW);
    expect(out).toEqual({ ok: true, fields: { kind: "bot", botId: "b1", threadId: "bt1", text: "hello", sendAt: NOW + 60_000 } });
  });

  it("resolves a room channel and its task threads", () => {
    const deps = targetDeps({
      group: (id) => (id === "g1" ? group() : undefined),
      groupTaskByThread: (groupId, threadId) => (groupId === "g1" && threadId === "task-t" ? { id: "t" } : undefined),
    });
    expect(resolveScheduledTarget(deps, auth, { ...base, groupId: "g1" }, NOW)).toMatchObject({ ok: true, fields: { kind: "group", groupId: "g1", threadId: "gt1" } });
    expect(resolveScheduledTarget(deps, auth, { ...base, groupId: "g1", threadId: "task-t" }, NOW)).toMatchObject({ ok: true, fields: { threadId: "task-t" } });
    expect(resolveScheduledTarget(deps, auth, { ...base, groupId: "g1", threadId: "nope" }, NOW)).toMatchObject({ ok: false, status: 404 });
  });

  it("refuses what a send now would refuse", () => {
    expect(resolveScheduledTarget(targetDeps(), auth, { ...base, botId: "ghost" }, NOW)).toMatchObject({ ok: false, status: 404 });
    expect(resolveScheduledTarget(targetDeps(), auth, { ...base, sendAt: NOW }, NOW)).toMatchObject({ ok: false, status: 400 });
    expect(resolveScheduledTarget(targetDeps(), auth, { ...base, text: "  " }, NOW)).toMatchObject({ ok: false, status: 400 });
    expect(resolveScheduledTarget(targetDeps(), auth, { ...base, botId: "b1", groupId: "g1" }, NOW)).toMatchObject({ ok: false, status: 400 });
    const archived = targetDeps({
      group: () => group({ archivedAt: NOW }),
      groupSendRefusal: (_auth, g) => (g.archivedAt != null ? { status: 403, error: "archived" } : null),
    });
    expect(resolveScheduledTarget(archived, auth, { ...base, groupId: "g1" }, NOW)).toMatchObject({ ok: false, status: 403 });
    const hidden = targetDeps({ sees: () => false });
    expect(resolveScheduledTarget(hidden, auth, { ...base, botId: "b1" }, NOW)).toMatchObject({ ok: false, status: 404 });
    const guest = targetDeps({ threadSendRefusal: () => "guests write only their own" });
    expect(resolveScheduledTarget(guest, auth, { ...base, botId: "b1" }, NOW)).toMatchObject({ ok: false, status: 403 });
  });
});

async function serve(deps: Parameters<typeof createScheduledMessageRoutes>[0], authOverride?: RequestAuth) {
  const routes: RouteHandler[] = [createScheduledMessageRoutes(deps)];
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    try {
      const handled = await dispatchRoutes(routes, {
        req, res, url, path: url.pathname, method: req.method ?? "GET",
        auth: authOverride ?? auth, json, readBody,
      });
      if (!handled) json(res, 404, { error: "no route" });
    } catch (error) {
      const status = (error as { status?: number })?.status ?? 500;
      json(res, status, { error: error instanceof Error ? error.message : String(error) });
    }
  });
  servers.push(server);
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

function routeDeps(store = tempStore(), over: Record<string, unknown> = {}) {
  return {
    scheduled: store,
    now: () => NOW,
    group: () => undefined,
    groupTaskByThread: () => undefined,
    bot: (id: string) => (id === "b1" ? bot() : undefined),
    botByThread: (threadId: string) => (threadId === "bt1" ? bot() : undefined),
    taskByThread: (botId: string, threadId: string) => (botId === "b1" && threadId === "bt1" ? {} : undefined),
    sees: () => true,
    groupSendRefusal: () => null,
    threadSendRefusal: () => null,
    actorKey: () => "owner",
    sender: () => undefined,
    trigger: () => ({ kind: "owner" as const }),
    ...over,
  } as Parameters<typeof createScheduledMessageRoutes>[0];
}

describe("scheduled message routes", () => {
  it("lists, schedules and cancels over HTTP", async () => {
    const base = await serve(routeDeps());
    expect(await (await fetch(`${base}/api/scheduled-messages`)).json()).toEqual({ scheduledMessages: [] });

    const created = await fetch(`${base}/api/scheduled-messages`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ botId: "b1", text: "be there", sendAt: NOW + 60_000 }),
    });
    expect(created.status).toBe(201);
    const { scheduledMessage } = await created.json() as { scheduledMessage: ScheduledMessage };
    expect(scheduledMessage).toMatchObject({ kind: "bot", botId: "b1", threadId: "bt1", status: "pending", createdBy: "owner" });

    const listed = await (await fetch(`${base}/api/scheduled-messages`)).json() as { scheduledMessages: ScheduledMessage[] };
    expect(listed.scheduledMessages.map((m) => m.id)).toEqual([scheduledMessage.id]);

    const canceled = await fetch(`${base}/api/scheduled-messages/${scheduledMessage.id}`, { method: "DELETE" });
    expect(canceled.status).toBe(200);
    expect((await canceled.json() as { scheduledMessage: ScheduledMessage }).scheduledMessage.status).toBe("canceled");
    expect((await fetch(`${base}/api/scheduled-messages/${scheduledMessage.id}`, { method: "DELETE" })).status).toBe(409);
  });

  it("refuses a past sendAt and a body that is not JSON", async () => {
    const base = await serve(routeDeps());
    const past = await fetch(`${base}/api/scheduled-messages`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ botId: "b1", text: "x", sendAt: NOW - 1 }),
    });
    expect(past.status).toBe(400);
    const bad = await fetch(`${base}/api/scheduled-messages`, { method: "POST", body: "not json" });
    expect(bad.status).toBe(400);
  });

  it("hides records the caller cannot see", async () => {
    const base = await serve(routeDeps(tempStore(), { sees: () => false }));
    const created = await fetch(`${base}/api/scheduled-messages`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ botId: "b1", text: "x", sendAt: NOW + 60_000 }),
    });
    // POST itself is refused because the target is not visible.
    expect(created.status).toBe(404);
    expect(await (await fetch(`${base}/api/scheduled-messages`)).json()).toEqual({ scheduledMessages: [] });
  });
});

describe("scheduled message sweep", () => {
  const record = (over: Partial<ScheduledMessage> = {}): ScheduledMessage => ({
    id: "r1", kind: "bot", botId: "b1", threadId: "bt1", text: "hi", sendAt: NOW, status: "pending",
    createdBy: "owner", createdAt: NOW - 1000, ...over,
  });

  it("delivers due records and marks them sent", async () => {
    const store = tempStore();
    store.add({ kind: "bot", botId: "b1", threadId: "bt1", text: "hi", sendAt: NOW - 1, createdBy: "o" });
    const sent: string[] = [];
    const sweep = createScheduledMessageSweep({
      scheduled: store, now: () => NOW, deliver: async (r) => { sent.push(r.id); return "sent"; },
    });
    await sweep.tick();
    expect(sent).toHaveLength(1);
    expect(store.list()[0]!.status).toBe("sent");
  });

  it("cancels a record whose target is gone", async () => {
    const store = tempStore();
    store.add({ kind: "bot", botId: "b1", threadId: "bt1", text: "hi", sendAt: NOW - 1, createdBy: "o" });
    const sweep = createScheduledMessageSweep({ scheduled: store, now: () => NOW, deliver: async () => "drop" });
    await sweep.tick();
    expect(store.list()[0]!.status).toBe("canceled");
  });

  it("retries a throwing delivery, then gives up after maxAttempts", async () => {
    const store = tempStore();
    store.add({ kind: "bot", botId: "b1", threadId: "bt1", text: "hi", sendAt: NOW - 1, createdBy: "o" });
    const sweep = createScheduledMessageSweep({
      scheduled: store, now: () => NOW, maxAttempts: 2,
      deliver: async () => { throw new Error("boom"); },
    });
    await sweep.tick();
    expect(store.list()[0]).toMatchObject({ status: "pending", attempts: 1 });
    await sweep.tick();
    expect(store.list()[0]).toMatchObject({ status: "canceled", attempts: 2 });
  });

  it("ignores records that are not due", async () => {
    const store = tempStore();
    store.add({ kind: "bot", botId: "b1", threadId: "bt1", text: "hi", sendAt: NOW + 1, createdBy: "o" });
    let calls = 0;
    const sweep = createScheduledMessageSweep({ scheduled: store, now: () => NOW, deliver: async () => { calls++; return "sent"; } });
    await sweep.tick();
    expect(calls).toBe(0);
    expect(store.list()[0]!.status).toBe("pending");
  });
});
