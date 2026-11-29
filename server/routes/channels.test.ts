// The channel route is the live seam between HTTP and the room's permission math. The math is unit-tested on its
// own; this harness pins the route wiring: a refused read never reaches the store, a slow-mode hold returns 429, and
// a withdraw only touches the sender's own line.

import type { IncomingMessage, ServerResponse } from "node:http";
import { describe, expect, it, vi } from "vitest";

import { createChannelRoutes, type ChannelRouteDeps } from "./channels.ts";
import { PASS, type RouteContext } from "./table.ts";
import type { RequestAuth } from "../request-auth.ts";
import type { GroupRecord, Message, Store } from "../store.ts";

type JsonReply = { status: number; body: any };

const OWNER: RequestAuth = { kind: "loopback", scopes: ["admin", "client"] } as RequestAuth;
const MEMBER: RequestAuth = { kind: "session", via: "bearer", scopes: ["client"], session: { id: "s1", email: "ana@team.test" } } as RequestAuth;

function group(over: Partial<GroupRecord> = {}): GroupRecord {
  return {
    id: "g1",
    threadId: "t1",
    name: "dev",
    memberIds: ["b1"],
    defaultResponder: { kind: "everyone" },
    bulletin: "",
    unread: false,
    createdAt: 1,
    busyBotId: null,
    tasks: [{ threadId: "t1", title: "main", createdAt: 1, updatedAt: 1 }],
    ...over,
  } as unknown as GroupRecord;
}

function msg(over: Partial<Message> = {}): Message {
  return { id: "m1", role: "user", kind: "text", text: "hi", at: 1, createdAt: 1, ...over } as unknown as Message;
}

function makeDeps(seed: { record?: GroupRecord; messages?: Message[] } = {}) {
  const record = seed.record ?? group();
  const messages = seed.messages ?? [];
  const broadcasts: unknown[] = [];
  const store = {
    group: vi.fn((id: string) => (id === record.id ? record : undefined)),
    groupTaskByThread: vi.fn((gid: string, tid: string) => gid === record.id ? record.tasks?.find((t) => t.threadId === tid) : undefined),
    bot: vi.fn(() => undefined),
    switchGroupTask: vi.fn((gid: string, tid: string) => {
      if (gid !== record.id) return null;
      if (!record.tasks?.some((t) => t.threadId === tid)) return null;
      return { ...record, threadId: tid };
    }),
    patchGroupTask: vi.fn((_gid: string, tid: string, patch: Record<string, unknown>) => {
      const task = record.tasks?.find((t) => t.threadId === tid);
      return task ? { ...task, ...patch } : null;
    }),
    patchGroup: vi.fn((_id: string, patch: Record<string, unknown>) => ({ ...record, ...patch })),
    messagesFor: vi.fn((_threadId: string) => messages),
    groupTasks: vi.fn((gid: string) => (gid === record.id ? record.tasks ?? [] : [])),
    deleteGroupTasks: vi.fn((gid: string, tids: string[]) => {
      if (gid !== record.id) return null;
      const deleted = (record.tasks ?? []).filter((t) => tids.includes(t.threadId)).map((t) => t.threadId);
      if (!deleted.length) return { group: record, deleted: [] };
      const remaining = (record.tasks ?? []).filter((t) => !tids.includes(t.threadId));
      if (!remaining.length) return null;
      return { group: { ...record, tasks: remaining }, deleted };
    }),
    deleteGroup: vi.fn(() => true),
    createGroupTask: vi.fn((_gid: string, title?: string) => ({ threadId: "t-new", title: title ?? "new", createdAt: 2, updatedAt: 2 })),
    appendMessage: vi.fn((_tid: string, message: Record<string, unknown>) => ({ id: "m-new", at: 2, createdAt: 2, ...message })),
    patchMessage: vi.fn((_tid: string, mid: string, patch: Record<string, unknown>) => {
      const source = messages.find((m) => m.id === mid);
      return source ? { ...source, ...patch } : null;
    }),
  } as unknown as Pick<Store, "group" | "groupTaskByThread" | "bot" | "switchGroupTask" | "patchGroupTask" | "patchGroup" | "messagesFor" | "groupTasks" | "deleteGroupTasks" | "deleteGroup" | "createGroupTask" | "appendMessage" | "patchMessage">;

  const deps: ChannelRouteDeps = {
    store,
    cfg: { budgets: {} } as ChannelRouteDeps["cfg"],
    userName: () => "User",
    desktopManaged: true,
    routines: () => null,
    broadcast: (payload) => { broadcasts.push(payload); },
    actorKey: () => "actor:1",
    threadStarters: { set: vi.fn() },
    phoneSecretSubmissions: { hasGroup: () => false, hasThread: () => false },
    sendSequencer: { run: async (_key, _fp, work) => work() },
    roomMemberContexts: { request: () => true },
    skillReview: { dropThread: vi.fn() },
    groupSpeakers: new Map(),
    groupTurnOperations: new Map(),
    lastReply: new Map(),
    cloudThreadRefusal: () => null,
    messageSender: (auth) => auth.kind === "session" ? { id: (auth as any).session?.email, kind: "person" } as any : undefined,
    usageTriggerFor: () => "user" as any,
    publicGroupState: (r) => ({ id: r.id, name: r.name, threadId: r.threadId, tasks: r.tasks } as any),
    groupWithThread: (r) => ({ id: r.id, name: r.name, threadId: r.threadId, tasks: r.tasks } as any),
    updateChannel: (_id, _value) => record,
    groupIsWorking: () => false,
    groupThreadIsWorking: () => false,
    readCursor: () => ({ lastReadMessageId: "m-last" }),
    threadRead: vi.fn(),
    pageSize: (raw) => {
      if (raw === null) return undefined;
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 0) return null;
      return n;
    },
    messagePage: (_threadId, limit) => ({ messages: limit === 0 ? [] : messages.slice(-(limit ?? messages.length)), hasMore: false, activeLeafId: null }),
    resolveReplyTarget: () => undefined,
    runningTurnInstance: () => null,
    engineSteersImages: () => false,
    startGroupTurn: vi.fn((_gid, text) => ({ id: "m-sent", role: "user", kind: "text", text, at: 2, createdAt: 2 } as any)),
    applyRoomHoldsFromMessage: vi.fn(),
    cancelGroupTurnOperations: vi.fn(),
    drainQueuedChannelSends: vi.fn(),
    clearTurnDigestState: vi.fn(),
    closeOpenApprovals: vi.fn(),
    revokeInternalCapabilitiesForThread: vi.fn(),
    stagedSkillCleanupsForThread: () => [],
    rejectDeletedThreadSkillStages: vi.fn(),
    memberAuthority: (auth) => auth.scopes.includes("admin")
      ? { memberKey: "owner@team.test", ownerOrAdmin: true }
      : { memberKey: (auth as any).session?.email ?? null, ownerOrAdmin: false },
  };
  return { deps, store, broadcasts, record, messages };
}

async function call(
  deps: ChannelRouteDeps,
  input: { method: string; path: string; body?: unknown; auth?: RequestAuth; query?: string },
): Promise<JsonReply & { out: typeof PASS | void }> {
  const replies: JsonReply[] = [];
  const url = new URL(`http://localhost${input.path}${input.query ? `?${input.query}` : ""}`);
  const out = await createChannelRoutes(deps)({
    req: { headers: {} } as IncomingMessage,
    res: {} as ServerResponse,
    url,
    path: url.pathname,
    method: input.method,
    auth: input.auth ?? OWNER,
    json: ((_res: ServerResponse, status: number, body: unknown) => { replies.push({ status, body }); }) as RouteContext["json"],
    readBody: (async () => input.body ?? null) as RouteContext["readBody"],
  });
  return { out, ...(replies[0] ?? { status: 0, body: undefined }) };
}

describe("channel routes", () => {
  it("passes on unrelated paths", async () => {
    const { deps } = makeDeps();
    const res = await call(deps, { method: "GET", path: "/api/bots/b1" });
    expect(res.out).toBe(PASS);
  });

  it("refuses switching into a task whose read key is denied", async () => {
    const { deps, store } = makeDeps({
      record: group({ channelOverrides: [{ target: "everyone", allow: [], deny: ["read"] }] as any }),
    });
    const res = await call(deps, { method: "POST", path: "/api/groups/g1/tasks/t1", auth: MEMBER });
    expect(res.status).toBe(403);
    expect(res.body.error).toContain("read");
    expect(store.switchGroupTask).not.toHaveBeenCalled();
  });

  it("switches tasks and returns the page when read is allowed", async () => {
    const { deps, store } = makeDeps();
    const res = await call(deps, { method: "POST", path: "/api/groups/g1/tasks/t1", query: "messages=0" });
    expect(res.status).toBe(200);
    expect(store.switchGroupTask).toHaveBeenCalledWith("g1", "t1");
    expect(res.body.group.threadId).toBe("t1");
    expect(res.body.group.messages).toBeUndefined();
  });

  it("refuses a message post when channel post permission is denied", async () => {
    const { deps } = makeDeps({
      record: group({ channelOverrides: [{ target: "everyone", allow: [], deny: ["post"] }] as any }),
    });
    const res = await call(deps, { method: "POST", path: "/api/groups/g1/messages", body: { text: "hello" }, auth: MEMBER });
    expect(res.status).toBe(403);
    expect(res.body.error).toContain("post");
  });

  it("returns 429 while slow mode holds the sender", async () => {
    const now = Date.now();
    const { deps } = makeDeps({
      record: group({ slowmodeSeconds: 60 } as any),
      messages: [msg({ sender: { id: "ana@team.test" } as any, createdAt: now - 5_000 })],
    });
    const res = await call(deps, { method: "POST", path: "/api/groups/g1/messages", body: { text: "hello again" }, auth: MEMBER });
    expect(res.status).toBe(429);
    expect(res.body.error).toContain("slow mode");
    expect(typeof res.body.retryAfterSeconds).toBe("number");
  });

  it("refuses a message post while the channel is archived, for a member", async () => {
    const { deps, store } = makeDeps({
      record: group({ archivedAt: Date.now() } as any),
    });
    const res = await call(deps, { method: "POST", path: "/api/groups/g1/messages", body: { text: "hello" }, auth: MEMBER });
    expect(res.status).toBe(403);
    expect(res.body.error).toContain("archived");
    expect(store.appendMessage).not.toHaveBeenCalled();
    expect(deps.startGroupTurn).not.toHaveBeenCalled();
  });

  it("refuses a message post while the channel is archived, even for an admin", async () => {
    const { deps } = makeDeps({
      record: group({ archivedAt: Date.now() } as any),
    });
    const res = await call(deps, { method: "POST", path: "/api/groups/g1/messages", body: { text: "hello" }, auth: OWNER });
    expect(res.status).toBe(403);
    expect(res.body.error).toContain("archived");
  });

  it("refuses a thread reply inside an archived channel the same way", async () => {
    const { deps } = makeDeps({
      record: group({
        archivedAt: Date.now(),
        tasks: [
          { threadId: "t1", title: "main", createdAt: 1, updatedAt: 1 },
          { threadId: "t2", title: "side", createdAt: 1, updatedAt: 1 },
        ] as any,
      }),
    });
    const res = await call(deps, { method: "POST", path: "/api/groups/g1/messages", body: { text: "hello", threadId: "t2" }, auth: MEMBER });
    expect(res.status).toBe(403);
    expect(res.body.error).toContain("archived");
    expect(deps.startGroupTurn).not.toHaveBeenCalled();
  });

  it("lets a message post through once the channel is unarchived", async () => {
    const { deps } = makeDeps({
      record: group({ archivedAt: null } as any),
    });
    const res = await call(deps, { method: "POST", path: "/api/groups/g1/messages", body: { text: "hello" }, auth: MEMBER });
    expect(res.status).toBe(202);
    expect(res.body.ok).toBe(true);
  });

  it("accepts a message post when slow mode window has passed", async () => {
    const now = Date.now();
    const { deps } = makeDeps({
      record: group({ slowmodeSeconds: 10 } as any),
      messages: [msg({ sender: { id: "ana@team.test" } as any, createdAt: now - 20_000 })],
    });
    const res = await call(deps, { method: "POST", path: "/api/groups/g1/messages", body: { text: "hello again" }, auth: MEMBER });
    expect(res.status).toBe(202);
    expect(res.body.ok).toBe(true);
  });

  it("withdraws only the sender's own message", async () => {
    const { deps, store } = makeDeps({
      messages: [msg({ id: "m1", sender: { id: "ana@team.test", kind: "person" } as any, text: "secret" })],
    });
    const res = await call(deps, { method: "POST", path: "/api/groups/g1/messages/m1/withdraw", body: {}, auth: MEMBER });
    expect(res.status).toBe(200);
    expect(store.patchMessage).toHaveBeenCalledWith("t1", "m1", expect.objectContaining({ deletedAt: expect.any(Number) }));
  });

  it("refuses withdrawing someone else's message", async () => {
    const { deps, store } = makeDeps({
      messages: [msg({ id: "m1", sender: { id: "other@team.test", kind: "person" } as any, text: "mine" })],
    });
    const res = await call(deps, { method: "POST", path: "/api/groups/g1/messages/m1/withdraw", body: {}, auth: MEMBER });
    expect(res.status).toBe(403);
    expect(store.patchMessage).not.toHaveBeenCalled();
  });

  it("refuses creating a task while the channel is archived", async () => {
    const { deps, store } = makeDeps({
      record: group({ archivedAt: Date.now() } as any),
    });
    const res = await call(deps, { method: "POST", path: "/api/groups/g1/tasks", body: { title: "Ship it" } });
    expect(res.status).toBe(403);
    expect(res.body.error).toContain("archived");
    expect(store.createGroupTask).not.toHaveBeenCalled();
  });

  it("creates a task in a channel", async () => {
    const { deps, store } = makeDeps();
    const res = await call(deps, { method: "POST", path: "/api/groups/g1/tasks", body: { title: "Ship it" } });
    expect(res.status).toBe(201);
    expect(store.createGroupTask).toHaveBeenCalledWith("g1", "Ship it");
    expect(res.body.task.threadId).toBe("t-new");
  });

  it("rejects deleting the last remaining task", async () => {
    const { deps } = makeDeps({ record: group({ tasks: [{ threadId: "t1", title: "main", createdAt: 1, updatedAt: 1 }] as any }) });
    const res = await call(deps, { method: "DELETE", path: "/api/groups/g1/tasks/t1" });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain("at least one task");
  });

  it("refuses steering a queued message while the channel is archived", async () => {
    const { deps, store } = makeDeps({
      record: group({ archivedAt: Date.now() } as any),
    });
    const res = await call(deps, { method: "POST", path: "/api/groups/g1/queue/q1/steer", body: {} });
    expect(res.status).toBe(403);
    expect(res.body.error).toContain("archived");
    expect(store.appendMessage).not.toHaveBeenCalled();
  });

  it("marks a room read through the personal read path when available", async () => {
    const { deps } = makeDeps();
    deps.personMarkRoom = vi.fn((_auth, room, unread) => ({ id: room.id, unread } as any));
    const res = await call(deps, { method: "POST", path: "/api/groups/g1/read", body: {} });
    expect(res.status).toBe(200);
    expect(deps.personMarkRoom).toHaveBeenCalledWith(OWNER, expect.objectContaining({ id: "g1" }), false);
  });
});
