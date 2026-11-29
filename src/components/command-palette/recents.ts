/** Most-recently-used entries for the command palette, persisted in
 * localStorage so "Recent" survives restarts. Pure helpers; the palette
 * component owns when entries are recorded. */

export type PaletteRecentKind = "bot" | "room" | "thread";

export interface PaletteRecent {
  kind: PaletteRecentKind;
  /** Bot id, room id, or the threadId itself for threads. */
  id: string;
  /** Thread owner (bot id or room id); only set for kind "thread". */
  ownerId?: string;
  /** Last known title, used when the live object is gone. */
  title?: string;
}

export const PALETTE_RECENTS_KEY = "whilo-palette-recents";
export const PALETTE_RECENTS_LIMIT = 8;

function getStore(): Storage | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

function isRecent(value: unknown): value is PaletteRecent {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as PaletteRecent;
  return (entry.kind === "bot" || entry.kind === "room" || entry.kind === "thread")
    && typeof entry.id === "string" && entry.id.length > 0;
}

export function readPaletteRecents(store: Storage | undefined = getStore()): PaletteRecent[] {
  try {
    const raw = store?.getItem(PALETTE_RECENTS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isRecent).slice(0, PALETTE_RECENTS_LIMIT) : [];
  } catch {
    return [];
  }
}

export function writePaletteRecents(
  recents: readonly PaletteRecent[],
  store: Storage | undefined = getStore(),
): void {
  try {
    store?.setItem(PALETTE_RECENTS_KEY, JSON.stringify(recents.slice(0, PALETTE_RECENTS_LIMIT)));
  } catch {
  }
}

function sameEntry(a: PaletteRecent, b: PaletteRecent): boolean {
  return a.kind === b.kind && a.id === b.id && a.ownerId === b.ownerId;
}

/** Moves `entry` to the front (or inserts it), drops duplicates and caps the
 * list, so the most recently opened item always leads. */
export function pushPaletteRecent(
  recents: readonly PaletteRecent[],
  entry: PaletteRecent,
  limit = PALETTE_RECENTS_LIMIT,
): PaletteRecent[] {
  const previous = recents.find((recent) => sameEntry(recent, entry));
  const merged = { ...entry, title: entry.title ?? previous?.title };
  const kept = recents.filter((recent) => !sameEntry(recent, entry));
  return [merged, ...kept].slice(0, limit);
}
