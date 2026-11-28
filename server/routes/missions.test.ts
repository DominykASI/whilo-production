import "./missions-test-setup.ts";

import type { IncomingMessage, ServerResponse } from "node:http";
import { describe, expect, it } from "vitest";

import type { RequestAuth } from "../request-auth.ts";
import type { Store as StoreType } from "../store.ts";
import { createMissionRoutes } from "./missions.ts";
import { PASS, type RouteContext } from "./table.ts";

async function freshStore() {
  const { Store } = await import("../store.ts");
  const store: StoreType = new Store(() => ({ instanceId: "claude", model: "m" }));
  const bot = store.createBot({ name: "Scout" })!;
  const task = store.createTask(bot.id, "Draft launch plan")!;
  return { store, Store, bot, task };
}

const owner: RequestAuth = { kind: "loopback", scopes: ["admin"] };
const member: RequestAuth = { kind: "session", session: { email: "member@team.test" } as never, via: "cookie", scopes: ["client"] };

function call(handler: ReturnType<typeof createMissionRoutes>, init: { method: string; path: string; body?: unknown; auth?: RequestAuth }) {
  const sent: Array<{ status: number; body: any }> = [];
  return handler({
    req: {} as IncomingMessage,
    res: {} as ServerResponse,
    url: new URL(`http://localhost${init.path}`),
    path: init.path,
    method: init.method,
    auth: init.auth ?? owner,
    json: ((_res: ServerResponse, status: number, response: unknown) => {
      sent.push({ status, body: response });
    }) as RouteContext["json"],
    readBody: (async () => init.body ?? {}) as RouteContext["readBody"],
  }).then((out) => ({ out, sent }));
}

describe("missions store", () => {
  it("creates, patches, lists and deletes missions, persisting across restarts", async () => {
    const { store, Store, task } = await freshStore();
    const created = store.createMission({ title: "Launch", goal: "Ship it", taskIds: [task.threadId] })!;
    expect(created).toMatchObject({ title: "Launch", goal: "Ship it", status: "active", taskIds: [task.threadId] });
    expect(store.createMission({ title: "" })).toBeNull();
    expect(store.createMission({ title: "Bad link", taskIds: ["no-such-thread"] })).toBeNull();

    const patched = store.patchMission(created.id, { status: "blocked", title: "Launch v2" })!;
    expect(patched).toMatchObject({ status: "blocked", title: "Launch v2" });
    expect(store.patchMission(created.id, { goal: "   " })!.goal).toBeUndefined();
    expect(store.missionList()[0]!.id).toBe(created.id);

    const reloaded = new Store(() => ({ instanceId: "claude", model: "m" }));
    expect(reloaded.mission(created.id)).toMatchObject({ title: "Launch v2", status: "blocked" });

    expect(store.deleteMission(created.id)).toBe(true);
    expect(store.deleteMission(created.id)).toBe(false);
    expect(new Store(() => ({ instanceId: "claude", model: "m" })).mission(created.id)).toBeNull();
  });
});

describe("missions routes", () => {
  it("serves the CRUD endpoints and guards writes", async () => {
    const { store, task } = await freshStore();
    const routes = createMissionRoutes({ store });

    const empty = await call(routes, { method: "GET", path: "/api/missions" });
    expect(empty.sent[0].status).toBe(200);
    expect(Array.isArray(empty.sent[0].body.missions)).toBe(true);

    const created = await call(routes, { method: "POST", path: "/api/missions", body: { title: "Launch", taskIds: [task.threadId] } });
    expect(created.sent[0].status).toBe(201);
    const mission = created.sent[0].body.mission;
    expect(mission.taskIds).toEqual([task.threadId]);

    const badStatus = await call(routes, { method: "POST", path: "/api/missions", body: { title: "X", status: "nope" } });
    expect(badStatus.sent[0].status).toBe(400);

    const unknownThread = await call(routes, { method: "POST", path: "/api/missions", body: { title: "X", taskIds: ["ghost"] } });
    expect(unknownThread.sent[0].status).toBe(400);

    const patched = await call(routes, { method: "PATCH", path: `/api/missions/${mission.id}`, body: { status: "done" } });
    expect(patched.sent[0].body.mission.status).toBe("done");

    const missing = await call(routes, { method: "GET", path: "/api/missions/nope" });
    expect(missing.sent[0].status).toBe(404);

    const denied = await call(routes, { method: "POST", path: "/api/missions", body: { title: "Nope" }, auth: member });
    expect(denied.sent[0].status).toBe(403);
    const readable = await call(routes, { method: "GET", path: "/api/missions", auth: member });
    expect(readable.sent[0].status).toBe(200);

    const deleted = await call(routes, { method: "DELETE", path: `/api/missions/${mission.id}` });
    expect(deleted.sent[0]).toEqual({ status: 200, body: { ok: true } });

    const other = await call(routes, { method: "GET", path: "/api/other" });
    expect(other.out).toBe(PASS);
  });
});
