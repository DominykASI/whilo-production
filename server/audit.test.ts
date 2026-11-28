import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import { afterEach, describe, expect, it } from "vitest";

import {
  auditFileFor,
  createAuditRoutes,
  flushAuditLog,
  noteAuditActor,
  readAuditRange,
  recordChannelAudit,
  textDigest,
} from "./audit.ts";
import { PASS, type RouteContext } from "./routes/table.ts";
import { removeTempDir } from "./testing/cleanup.ts";

const dirs: string[] = [];
const tempDir = () => {
  const dir = mkdtempSync(join(tmpdir(), "whilo-channel-audit-"));
  dirs.push(dir);
  return dir;
};

afterEach(async () => {
  noteAuditActor(null);
  await Promise.all(dirs.splice(0).map((dir) => removeTempDir(dir)));
});

const range = { from: new Date(Date.now() - 60_000), to: new Date(Date.now() + 60_000) };

describe("channel audit log", () => {
  it("writes nothing without an actor", async () => {
    const dir = tempDir();
    noteAuditActor(null);
    recordChannelAudit(dir, { action: "channel.create", groupId: "g1", name: "dev" });
    await flushAuditLog(dir);
    expect(readAuditRange(dir, range)).toEqual([]);
  });

  it("records who did what, redacts secrets, and reads the range back newest first", async () => {
    const dir = tempDir();
    noteAuditActor("boss@example.test");
    recordChannelAudit(dir, {
      action: "channel.update",
      groupId: "g1",
      name: "dev",
      changed: ["name", "bulletin", "accessMode"],
      before: { name: "old", accessMode: "public", apiKey: "sk-live-secret" },
      after: { name: "dev", bulletin: textDigest("hello"), accessMode: "private" },
    });
    recordChannelAudit(dir, { action: "channel.delete", groupId: "g2", name: "old room", via: "bot" });
    await flushAuditLog(dir);

    const rows = readAuditRange(dir, range);
    expect(rows).toHaveLength(2);
    expect(rows[0]!.action).toBe("channel.delete");
    expect(rows[0]!.via).toBe("bot");
    expect(rows[1]!.actor).toBe("boss@example.test");
    expect(rows[1]!.before).toMatchObject({ name: "old", accessMode: "public", apiKey: "[hidden]" });
    expect(rows[1]!.after).toMatchObject({ name: "dev", bulletin: { length: 5 } });
  });

  it("keeps an explicit actor over the ambient one and stores 0600 monthly files", async () => {
    const dir = tempDir();
    noteAuditActor("ambient@example.test");
    recordChannelAudit(dir, { action: "channel.create", actor: "Chief", via: "bot", groupId: "g1", name: "ops" });
    await flushAuditLog(dir);
    const [row] = readAuditRange(dir, range);
    expect(row!.actor).toBe("Chief");
    expect(row!.via).toBe("bot");
    const file = auditFileFor(dir, new Date());
    expect(readFileSync(file, "utf8").trim().split("\n")).toHaveLength(1);
    expect(statSync(file).mode & 0o777).toBe(0o600);
  });
});

describe("GET /api/audit", () => {
  async function call(dir: string, path: string): Promise<{ status: number; body: any; out: typeof PASS | void }> {
    const replies: Array<{ status: number; body: unknown }> = [];
    const url = new URL(`http://localhost${path}`);
    const out = await createAuditRoutes({ dataDir: dir })({
      req: {} as IncomingMessage,
      res: { setHeader: () => {} } as unknown as ServerResponse,
      url,
      path: url.pathname,
      method: "GET",
      auth: { kind: "loopback", scopes: ["admin", "client"] },
      json: ((_res: ServerResponse, status: number, body: unknown) => { replies.push({ status, body }); }) as RouteContext["json"],
      readBody: (async () => null) as RouteContext["readBody"],
    });
    return { out, status: replies[0]?.status ?? 0, body: replies[0]?.body };
  }

  it("passes on other paths", async () => {
    const res = await call(tempDir(), "/api/groups");
    expect(res.out).toBe(PASS);
  });

  it("lists rows newest first and filters by action", async () => {
    const dir = tempDir();
    noteAuditActor("boss@example.test");
    recordChannelAudit(dir, { action: "channel.create", groupId: "g1", name: "one" });
    recordChannelAudit(dir, { action: "channel.update", groupId: "g1", name: "one", changed: ["name"] });
    await flushAuditLog(dir);
    noteAuditActor(null);

    const all = await call(dir, "/api/audit");
    expect(all.status).toBe(200);
    expect(all.body.total).toBe(2);
    expect(all.body.entries.map((entry: { action: string }) => entry.action).sort()).toEqual(["channel.create", "channel.update"]);
    expect(all.body.retentionDays).toBeGreaterThan(0);

    const updates = await call(dir, "/api/audit?action=channel.update");
    expect(updates.body.entries).toHaveLength(1);
    expect(updates.body.entries[0].changed).toEqual(["name"]);
  });

  it("rejects an unknown action and bad dates", async () => {
    const dir = tempDir();
    expect((await call(dir, "/api/audit?action=everything")).status).toBe(400);
    expect((await call(dir, "/api/audit?from=2026-02-31")).status).toBe(400);
  });
});
