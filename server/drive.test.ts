// The Drive's store and routes: one JSON file under DATA_DIR, CRUD under /api/drive, the caller as author.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import { afterEach, describe, expect, it } from "vitest";

import { checkDriveDocAuthor, checkDriveDocCreate, checkDriveDocPatch, createDriveRoutes, DriveDocs } from "./drive.ts";
import type { RequestAuth } from "./request-auth.ts";
import { PASS, type RouteContext } from "./routes/table.ts";
import type { WireDriveDoc } from "../shared/wire.ts";

const OWNER: RequestAuth = { kind: "loopback", scopes: ["admin", "client"] } as RequestAuth;
const MEMBER: RequestAuth = {
  kind: "session", via: "bearer", scopes: ["client"],
  session: { id: "s1", label: "Ana", email: "ana@team.test", tokenHash: "x", scopes: ["client"], createdAt: 1, lastSeenAt: 1, expiresAt: 9e15 },
} as RequestAuth;

const dirs: string[] = [];
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "whilo-drive-"));
  dirs.push(dir);
  return dir;
}
afterEach(() => { while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true }); });

type JsonReply = { status: number; body: any };

async function call(
  docs: DriveDocs,
  input: { method: string; path: string; body?: unknown; auth?: RequestAuth },
): Promise<JsonReply & { out: typeof PASS | void }> {
  const replies: JsonReply[] = [];
  const url = new URL(`http://localhost${input.path}`);
  const out = await createDriveRoutes({ docs, localName: "Ryan" })({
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

describe("drive doc checks", () => {
  it("accepts a minimal create and defaults kind and content", () => {
    expect(checkDriveDocCreate({ title: "  Q3 report  " })).toEqual({
      ok: true, fields: { title: "Q3 report", kind: "document", content: "" },
    });
  });

  it("refuses a missing title, an unknown kind and oversized content", () => {
    expect(checkDriveDocCreate({})).toEqual({ ok: false, error: "title" });
    expect(checkDriveDocCreate({ title: "x", kind: "spreadsheet" })).toEqual({ ok: false, error: "kind" });
    expect(checkDriveDocCreate({ title: "x", content: "a".repeat(256 * 1024 + 1) })).toEqual({ ok: false, error: "content" });
  });

  it("patches any subset and refuses an empty patch", () => {
    expect(checkDriveDocPatch({ title: "New" })).toEqual({ ok: true, patch: { title: "New" } });
    expect(checkDriveDocPatch({ kind: "diff", content: "- a\n+ b" })).toEqual({ ok: true, patch: { kind: "diff", content: "- a\n+ b" } });
    expect(checkDriveDocPatch({})).toEqual({ ok: false, error: "empty" });
    expect(checkDriveDocPatch({ title: "" })).toEqual({ ok: false, error: "title" });
  });

  it("validates an agent author and rejects malformed ones", () => {
    expect(checkDriveDocAuthor({ type: "agent", id: "bot-1", name: "Scout" })).toEqual({ type: "agent", id: "bot-1", name: "Scout" });
    expect(checkDriveDocAuthor({ type: "robot", id: "x", name: "y" })).toBeNull();
    expect(checkDriveDocAuthor("agent")).toBeNull();
    expect(checkDriveDocAuthor({ type: "agent", id: "", name: "y" })).toBeNull();
  });
});

describe("DriveDocs store", () => {
  it("creates, lists newest-first, patches, removes and survives a reload", () => {
    const dir = tempDir();
    const docs = new DriveDocs(dir);
    const author = { type: "person" as const, id: "local", name: "You" };
    const a = docs.create({ title: "Older", kind: "document", content: "one" }, author)!;
    const b = docs.create({ title: "Newer", kind: "diff", content: "- x\n+ y" }, author)!;
    expect(docs.list().map((doc) => doc.id)).toEqual([b.id, a.id]);

    const patched = docs.patch(a.id, { title: "Older v2" })!;
    expect(patched.title).toBe("Older v2");
    expect(patched.updatedAt).toBeGreaterThanOrEqual(a.updatedAt);
    const ordered = docs.list();
    expect(ordered[0]!.updatedAt).toBeGreaterThanOrEqual(ordered[1]!.updatedAt);
    expect(ordered.map((doc) => doc.id).sort()).toEqual([a.id, b.id].sort());

    expect(docs.remove(b.id)).toBe(true);
    expect(docs.get(b.id)).toBeUndefined();
    expect(docs.remove(b.id)).toBe(false);

    const reloaded = new DriveDocs(dir);
    expect(reloaded.list().map((doc) => doc.title)).toEqual(["Older v2"]);
    expect(reloaded.get(a.id)!.content).toBe("one");
    const onDisk = JSON.parse(readFileSync(join(dir, "drive-docs.json"), "utf8"));
    expect(onDisk).toHaveLength(1);
  });

  it("drops malformed rows on load instead of failing", () => {
    const dir = tempDir();
    const docs = new DriveDocs(dir);
    docs.create({ title: "Keep", kind: "table", content: "| a |" }, { type: "agent", id: "b", name: "Bot" });
    const file = join(dir, "drive-docs.json");
    const rows = JSON.parse(readFileSync(file, "utf8"));
    rows.push({ id: "bad", title: "", kind: "nope" }, "junk", null);
    writeFileSync(file, JSON.stringify(rows));
    const reloaded = new DriveDocs(dir);
    expect(reloaded.list().map((doc: WireDriveDoc) => doc.title)).toEqual(["Keep"]);
  });
});

describe("drive routes", () => {
  it("passes on unrelated paths", async () => {
    const docs = new DriveDocs(tempDir());
    const res = await call(docs, { method: "GET", path: "/api/bots" });
    expect(res.out).toBe(PASS);
  });

  it("lists, creates with the caller as author, gets, patches and deletes", async () => {
    const docs = new DriveDocs(tempDir());
    const empty = await call(docs, { method: "GET", path: "/api/drive" });
    expect(empty.status).toBe(200);
    expect(empty.body.docs).toEqual([]);

    const created = await call(docs, {
      method: "POST", path: "/api/drive", auth: MEMBER,
      body: { title: "Org chart", kind: "diagram", content: "```mermaid\ngraph TD\n```", author: { type: "agent", id: "scout", name: "Scout" } },
    });
    expect(created.status).toBe(201);
    expect(created.body.doc.title).toBe("Org chart");
    expect(created.body.doc.author).toEqual({ type: "agent", id: "scout", name: "Scout" });
    const id = created.body.doc.id as string;

    const listed = await call(docs, { method: "GET", path: "/api/drive" });
    expect(listed.body.docs).toHaveLength(1);

    const fetched = await call(docs, { method: "GET", path: `/api/drive/${id}` });
    expect(fetched.status).toBe(200);
    expect(fetched.body.doc.kind).toBe("diagram");

    const patched = await call(docs, { method: "PATCH", path: `/api/drive/${id}`, body: { content: "graph LR" } });
    expect(patched.status).toBe(200);
    expect(patched.body.doc.content).toBe("graph LR");

    const deleted = await call(docs, { method: "DELETE", path: `/api/drive/${id}` });
    expect(deleted.status).toBe(200);
    expect(deleted.body.ok).toBe(true);
    const gone = await call(docs, { method: "GET", path: `/api/drive/${id}` });
    expect(gone.status).toBe(404);
  });

  it("names a session caller when no agent author is given", async () => {
    const docs = new DriveDocs(tempDir());
    const res = await call(docs, { method: "POST", path: "/api/drive", auth: MEMBER, body: { title: "Notes" } });
    expect(res.body.doc.author).toEqual({ type: "person", id: "ana@team.test", name: "Ana" });
    expect(res.body.doc.kind).toBe("document");
  });

  it("refuses bad bodies and unknown docs", async () => {
    const docs = new DriveDocs(tempDir());
    expect((await call(docs, { method: "POST", path: "/api/drive", body: {} })).status).toBe(400);
    expect((await call(docs, { method: "POST", path: "/api/drive", body: { title: "x", kind: "nope" } })).status).toBe(400);
    expect((await call(docs, { method: "PATCH", path: "/api/drive/none", body: {} })).status).toBe(400);
    expect((await call(docs, { method: "GET", path: "/api/drive/none" })).status).toBe(404);
    expect((await call(docs, { method: "DELETE", path: "/api/drive/none" })).status).toBe(404);
    expect((await call(docs, { method: "PUT", path: "/api/drive" })).status).toBe(405);
  });
});
