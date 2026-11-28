// The Drive's document library: reports, org charts, tables and diffs people and agents leave behind (the
// upstream Drive's artifact surface). Documents are small markdown records in one JSON file under DATA_DIR,
// like bots.json and groups.json; there is no blob store yet, so binary files stay attachments, not Drive docs.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { OwnedFile } from "./atomic.ts";
import { newId } from "./contracts.ts";
import type { RequestAuth } from "./request-auth.ts";
import { PASS, type RouteHandler } from "./routes/table.ts";
import { DRIVE_DOC_KINDS, type DriveDocAuthor, type DriveDocKind, type WireDriveDoc } from "../shared/wire.ts";

export const DRIVE_DOC_TITLE_MAX = 200;
export const DRIVE_DOC_CONTENT_MAX = 256 * 1024;
export const DRIVE_DOCS_MAX = 5000;

const KINDS: ReadonlySet<string> = new Set(DRIVE_DOC_KINDS);

export function isDriveDocKind(value: unknown): value is DriveDocKind {
  return typeof value === "string" && KINDS.has(value);
}

export interface DriveDocFields {
  title: string;
  kind: DriveDocKind;
  content: string;
}

export type DriveDocCheck = { ok: true; fields: DriveDocFields } | { ok: false; error: "title" | "kind" | "content" };

/** A create body: title required, kind and content optional. */
export function checkDriveDocCreate(raw: Record<string, unknown>): DriveDocCheck {
  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  if (!title || title.length > DRIVE_DOC_TITLE_MAX) return { ok: false, error: "title" };
  const kind = raw.kind === undefined ? "document" : raw.kind;
  if (!isDriveDocKind(kind)) return { ok: false, error: "kind" };
  const content = raw.content === undefined ? "" : raw.content;
  if (typeof content !== "string" || content.length > DRIVE_DOC_CONTENT_MAX) return { ok: false, error: "content" };
  return { ok: true, fields: { title, kind, content } };
}

/** A patch body: any subset of the fields; at least one must be present and valid. */
export function checkDriveDocPatch(raw: Record<string, unknown>): { ok: true; patch: Partial<DriveDocFields> } | { ok: false; error: "title" | "kind" | "content" | "empty" } {
  const patch: Partial<DriveDocFields> = {};
  if (raw.title !== undefined) {
    const title = typeof raw.title === "string" ? raw.title.trim() : "";
    if (!title || title.length > DRIVE_DOC_TITLE_MAX) return { ok: false, error: "title" };
    patch.title = title;
  }
  if (raw.kind !== undefined) {
    if (!isDriveDocKind(raw.kind)) return { ok: false, error: "kind" };
    patch.kind = raw.kind;
  }
  if (raw.content !== undefined) {
    if (typeof raw.content !== "string" || raw.content.length > DRIVE_DOC_CONTENT_MAX) return { ok: false, error: "content" };
    patch.content = raw.content;
  }
  if (!Object.keys(patch).length) return { ok: false, error: "empty" };
  return { ok: true, patch };
}

/** An agent-filed document may name its author; anything malformed falls back to the caller. */
export function checkDriveDocAuthor(raw: unknown): DriveDocAuthor | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (r.type !== "person" && r.type !== "agent") return null;
  if (typeof r.id !== "string" || !r.id.trim() || r.id.length > 120) return null;
  if (typeof r.name !== "string" || !r.name.trim() || r.name.length > 120) return null;
  return { type: r.type, id: r.id.trim(), name: r.name.trim() };
}

function wireDoc(raw: unknown): WireDriveDoc | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || !r.id) return null;
  if (typeof r.title !== "string" || !r.title) return null;
  if (!isDriveDocKind(r.kind)) return null;
  if (typeof r.content !== "string") return null;
  const author = checkDriveDocAuthor(r.author);
  if (!author) return null;
  if (typeof r.createdAt !== "number" || !Number.isFinite(r.createdAt)) return null;
  if (typeof r.updatedAt !== "number" || !Number.isFinite(r.updatedAt)) return null;
  return { id: r.id, title: r.title, kind: r.kind, content: r.content, author, createdAt: r.createdAt, updatedAt: r.updatedAt };
}

export class DriveDocs {
  private docs: WireDriveDoc[] = [];
  private readonly file: OwnedFile;

  constructor(dir: string) {
    this.file = new OwnedFile(join(dir, "drive-docs.json"), { mode: 0o600 });
    try {
      if (!existsSync(this.file.path)) return;
      const text = readFileSync(this.file.path, "utf8");
      const parsed: unknown = JSON.parse(text);
      if (Array.isArray(parsed)) this.docs = parsed.map(wireDoc).filter((doc): doc is WireDriveDoc => doc !== null).slice(0, DRIVE_DOCS_MAX);
      this.file.loaded(text);
    } catch {
      this.docs = [];
    }
  }

  list(): WireDriveDoc[] {
    return [...this.docs].sort((a, b) => b.updatedAt - a.updatedAt || a.title.localeCompare(b.title));
  }

  get(id: string): WireDriveDoc | undefined {
    return this.docs.find((doc) => doc.id === id);
  }

  create(fields: DriveDocFields, author: DriveDocAuthor): WireDriveDoc | null {
    if (this.docs.length >= DRIVE_DOCS_MAX) return null;
    const now = Date.now();
    const doc: WireDriveDoc = { id: newId(), ...fields, author, createdAt: now, updatedAt: now };
    this.docs.push(doc);
    this.save();
    return doc;
  }

  patch(id: string, patch: Partial<DriveDocFields>): WireDriveDoc | null {
    const doc = this.get(id);
    if (!doc) return null;
    Object.assign(doc, patch, { updatedAt: Date.now() });
    this.save();
    return doc;
  }

  remove(id: string): boolean {
    const index = this.docs.findIndex((doc) => doc.id === id);
    if (index < 0) return false;
    this.docs.splice(index, 1);
    this.save();
    return true;
  }

  private save(): void {
    this.file.write(JSON.stringify(this.docs));
  }
}

export function createDriveDocs(dir: string): DriveDocs {
  return new DriveDocs(dir);
}

export interface DriveRouteDeps {
  docs: DriveDocs;
  /** The name a session-less caller's documents carry. */
  localName?: string;
}

function callerAuthor(auth: RequestAuth, localName: string): DriveDocAuthor {
  if (auth.kind === "session") {
    const session = auth.session;
    const name = (session.label || session.email || "Person").trim();
    return { type: "person", id: session.email ?? session.userId ?? session.id, name: name || "Person" };
  }
  return { type: "person", id: "local", name: localName || "You" };
}

/** /api/drive: the document library. Runs after the auth gate, so every caller is authenticated. */
export function createDriveRoutes(deps: DriveRouteDeps): RouteHandler {
  return async ({ req, res, path, method, auth, json, readBody }) => {
    const match = /^\/api\/drive(?:\/([\w-]+))?$/.exec(path);
    if (!match) return PASS;
    const id = match[1];

    if (!id) {
      if (method === "GET") return json(res, 200, { docs: deps.docs.list() });
      if (method !== "POST") return json(res, 405, { error: "method not allowed" });
      const body = await readBody(req);
      const raw = body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : {};
      const checked = checkDriveDocCreate(raw);
      if (!checked.ok) return json(res, 400, { error: `invalid drive doc ${checked.error}` });
      const doc = deps.docs.create(checked.fields, checkDriveDocAuthor(raw.author) ?? callerAuthor(auth, deps.localName ?? "You"));
      if (!doc) return json(res, 507, { error: "the Drive is full" });
      return json(res, 201, { doc });
    }

    if (method === "GET") {
      const doc = deps.docs.get(id);
      return doc ? json(res, 200, { doc }) : json(res, 404, { error: "not found" });
    }
    if (method === "PATCH") {
      const body = await readBody(req);
      const raw = body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : {};
      const checked = checkDriveDocPatch(raw);
      if (!checked.ok) return json(res, 400, { error: checked.error === "empty" ? "nothing to change" : `invalid drive doc ${checked.error}` });
      const doc = deps.docs.patch(id, checked.patch);
      return doc ? json(res, 200, { doc }) : json(res, 404, { error: "not found" });
    }
    if (method === "DELETE") {
      return deps.docs.remove(id) ? json(res, 200, { ok: true }) : json(res, 404, { error: "not found" });
    }
    return json(res, 405, { error: "method not allowed" });
  };
}
