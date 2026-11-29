// Pure rules for the Drive list toolbar and the Markdown import: which docs a query and kind chip keep,
// how the list orders, and how a dropped .md file becomes a draft. The page wires these to state and the API.
import { DRIVE_CONTENT_MAX, DRIVE_TITLE_MAX, sortDriveDocs, type DriveDocKind, type WireDriveDoc } from "@/lib/drive";

export type DriveDocSort = "recent" | "title";
export type DriveDocKindFilter = DriveDocKind | "all";

export interface DriveDocFilter {
  query: string;
  kind: DriveDocKindFilter;
}

const matchesQuery = (doc: WireDriveDoc, query: string): boolean =>
  doc.title.toLowerCase().includes(query)
  || doc.author.name.toLowerCase().includes(query)
  || doc.content.toLowerCase().includes(query);

/** The list after the search box and the kind chips. An empty query keeps every kind's docs. */
export function filterDriveDocs(docs: readonly WireDriveDoc[], filter: DriveDocFilter): WireDriveDoc[] {
  const query = filter.query.trim().toLowerCase();
  return docs.filter((doc) => (filter.kind === "all" || doc.kind === filter.kind) && (!query || matchesQuery(doc, query)));
}

export function isDriveDocFilterActive(filter: DriveDocFilter): boolean {
  return filter.kind !== "all" || filter.query.trim().length > 0;
}

/** "recent" is the Drive's own order (newest edit first); "title" is A–Z for scanning a long library. */
export function sortDriveDocsBy(docs: readonly WireDriveDoc[], sort: DriveDocSort): WireDriveDoc[] {
  if (sort === "title") return [...docs].sort((a, b) => a.title.localeCompare(b.title));
  return sortDriveDocs(docs);
}

export type DriveImportCheck =
  | { ok: true; title: string; content: string }
  | { ok: false; error: "unsupported" | "tooLarge" | "unreadable" };

const IMPORT_EXTENSIONS = /\.(?:md|markdown|txt)$/i;

/** A dropped or picked file becomes a create draft: Markdown or plain text only, within the content cap.
 * The title is the file's name, or its first heading when the name is generic. */
export async function checkDriveImportFile(file: { name: string; size: number; type: string; text: () => Promise<string> }): Promise<DriveImportCheck> {
  const looksText = IMPORT_EXTENSIONS.test(file.name) || file.type.startsWith("text/") || file.type === "application/markdown";
  if (!looksText) return { ok: false, error: "unsupported" };
  if (file.size > DRIVE_CONTENT_MAX) return { ok: false, error: "tooLarge" };
  let content: string;
  try {
    content = await file.text();
  } catch {
    return { ok: false, error: "unreadable" };
  }
  if (content.length > DRIVE_CONTENT_MAX) return { ok: false, error: "tooLarge" };
  const base = file.name.replace(IMPORT_EXTENSIONS, "").trim();
  const heading = content.split("\n").map((line) => line.trim()).find((line) => line.startsWith("#"));
  const fromHeading = heading ? heading.replace(/^#+\s*/, "").trim() : "";
  // Empty when neither the file name nor a heading gives one; the form fills its own localized fallback.
  return { ok: true, title: (base || fromHeading).slice(0, DRIVE_TITLE_MAX).trim(), content };
}
