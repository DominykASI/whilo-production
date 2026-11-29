// The Drive's document library: pure rules for the draft form, the list order and the row excerpt,
// plus the JSON calls the page makes. Records live server-side in drive-docs.json (server/drive.ts).
import { DRIVE_DOC_KINDS, type DriveDocKind, type WireDriveDoc } from "../../shared/wire.ts";
import { api } from "@/state/api";

export const DRIVE_TITLE_MAX = 200;
export const DRIVE_CONTENT_MAX = 256 * 1024;
export const DRIVE_EXCERPT_MAX = 140;

export { DRIVE_DOC_KINDS };
export type { DriveDocKind, WireDriveDoc };

export function isDriveDocKind(value: unknown): value is DriveDocKind {
  return typeof value === "string" && (DRIVE_DOC_KINDS as readonly string[]).includes(value);
}

export interface DriveDocDraft {
  title: string;
  kind: DriveDocKind;
  content: string;
}

export type DriveDocDraftCheck = { ok: true; draft: DriveDocDraft } | { ok: false; error: "title" | "kind" | "content" };

/** What the create form may send: a trimmed title of 1–200 chars, a known kind, markdown content up to the cap. */
export function checkDriveDocDraft(input: { title?: unknown; kind?: unknown; content?: unknown }): DriveDocDraftCheck {
  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (!title || title.length > DRIVE_TITLE_MAX) return { ok: false, error: "title" };
  const kind = input.kind === undefined ? "document" : input.kind;
  if (!isDriveDocKind(kind)) return { ok: false, error: "kind" };
  const content = typeof input.content === "string" ? input.content : "";
  if (content.length > DRIVE_CONTENT_MAX) return { ok: false, error: "content" };
  return { ok: true, draft: { title, kind, content } };
}

/** Newest edit first; ties by title so the order is stable. */
export function sortDriveDocs(docs: readonly WireDriveDoc[]): WireDriveDoc[] {
  return [...docs].sort((a, b) => b.updatedAt - a.updatedAt || a.title.localeCompare(b.title));
}

/** The list row's one-line preview: the first lines of the document, markdown markers stripped. */
export function driveDocExcerpt(content: string, max = DRIVE_EXCERPT_MAX): string {
  const plain = content
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 3)
    .join(" ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/`{1,3}[^`]*`{0,3}/g, " ")
    .replace(/[#>*_~|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= max) return plain;
  return `${plain.slice(0, max - 1).trimEnd()}…`;
}

/** A doc the global search asked the Drive page to open. The page may mount
 * after the request (the surface switch is a dispatch, not a mount), so the
 * id waits here until DrivePage takes it on mount. */
let pendingDocId: string | null = null;

export function requestDriveDocOpen(id: string): void {
  pendingDocId = id;
}

export function takeDriveDocOpen(): string | null {
  const id = pendingDocId;
  pendingDocId = null;
  return id;
}

export const driveDocsApi = {
  list: () => api<{ docs: WireDriveDoc[] }>("/api/drive"),
  create: (draft: DriveDocDraft) => api<{ doc: WireDriveDoc }>("/api/drive", { method: "POST", body: JSON.stringify(draft) }),
  update: (id: string, patch: Partial<DriveDocDraft>) => api<{ doc: WireDriveDoc }>(`/api/drive/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
  remove: (id: string) => api<{ ok: true }>(`/api/drive/${id}`, { method: "DELETE" }),
};
