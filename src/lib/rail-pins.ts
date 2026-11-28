import { useSyncExternalStore } from "react";

/** Every surface the sidebar rail can carry, in the order a fresh install pins them. Mirrors the OpenBot rail: a catalog
 * the person curates by pinning and unpinning, kept in one list so the rail, the "More" sheet and persistence never drift. */
export type RailItemId =
  | "automations"
  | "team-map"
  | "workflows"
  | "tasks"
  | "usage"
  | "library"
  | "sheets"
  | "whilo-data"
  | "plans"
  | "marketplace"
  | "server-cloud"
  | "missions"
  | "drive"
  | "scheduled"
  | "files";

/** The whole catalog, in the order the "More" sheet lists it (and the order a newly pinned item takes on the rail).
 *  "agenda" and "whiteboard" were merged: agenda -> automations (Automações & Agenda), whiteboard -> workflows. */
export const RAIL_CATALOG: readonly RailItemId[] = [
  "automations",
  "team-map",
  "workflows",
  "tasks",
  "usage",
  "library",
  "sheets",
  "whilo-data",
  "plans",
  "marketplace",
  "server-cloud",
  "missions",
  "drive",
  "scheduled",
  "files",
];

/** What a fresh install shows. Every surface starts pinned, so the rail is complete until the person hides what they do
 * not use — the same "everything present, curate down" start as OpenBot. */
export const RAIL_DEFAULT: readonly RailItemId[] = [...RAIL_CATALOG];

/** The surfaces the focused Pets experience keeps available, whatever the person pinned. */
export const RAIL_PETS_ITEMS: ReadonlySet<RailItemId> = new Set<RailItemId>([
  "team-map",
  "files",
  "library",
  "plans",
  "marketplace",
]);

/** The key the pinned list is kept under, so the rail survives a reload and other tabs see a toggle at once. */
export const RAIL_KEY = "whilo.railPins.v1";

const KNOWN = new Set<string>(RAIL_CATALOG);

/** Legacy ids folded into the current catalog, so a stored rail migrates instead of dropping items. */
const LEGACY_RAIL_ID: Record<string, RailItemId> = {
  agenda: "automations",
  whiteboard: "workflows",
};

function migrateItem(value: unknown): RailItemId | null {
  if (typeof value !== "string") return null;
  if (KNOWN.has(value)) return value as RailItemId;
  return LEGACY_RAIL_ID[value] ?? null;
}

/** A stored list, cleaned: unknown ids dropped, duplicates collapsed, order preserved. Missing or unreadable keeps the
 * whole catalog pinned (the fresh-install start), and an explicitly empty list stays empty so hiding everything sticks. */
export function parseRailPins(value: string | null): RailItemId[] {
  if (value === null || value === undefined) return [...RAIL_DEFAULT];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [...RAIL_DEFAULT];
    const seen = new Set<RailItemId>();
    for (const entry of parsed) {
      const id = migrateItem(entry);
      if (id) seen.add(id);
    }
    return RAIL_CATALOG.filter((id) => seen.has(id));
  } catch {
    return [...RAIL_DEFAULT];
  }
}

export function loadRailPins(storage?: Pick<Storage, "getItem"> | null): RailItemId[] {
  try {
    const target = storage === undefined ? (globalThis.localStorage ?? null) : storage;
    return parseRailPins(target?.getItem(RAIL_KEY) ?? null);
  } catch {
    return [...RAIL_DEFAULT];
  }
}

export function saveRailPins(items: readonly RailItemId[], storage?: Pick<Storage, "setItem"> | null): void {
  try {
    const target = storage === undefined ? (globalThis.localStorage ?? null) : storage;
    target?.setItem(RAIL_KEY, JSON.stringify(RAIL_CATALOG.filter((id) => items.includes(id))));
  } catch {
  }
}

/** Adds `id` at the catalog's own place, so the rail never depends on the order pins were toggled in. */
export function pinRailItem(items: readonly RailItemId[], id: RailItemId): RailItemId[] {
  if (items.includes(id)) return [...items];
  return RAIL_CATALOG.filter((candidate) => candidate === id || items.includes(candidate));
}

export function unpinRailItem(items: readonly RailItemId[], id: RailItemId): RailItemId[] {
  return items.filter((candidate) => candidate !== id);
}

export function toggleRailPin(items: readonly RailItemId[], id: RailItemId): RailItemId[] {
  return items.includes(id) ? unpinRailItem(items, id) : pinRailItem(items, id);
}

let railSessionChoice: RailItemId[] | undefined;
let railSnapshot: RailItemId[] | undefined;
let railSnapshotKey = "";
const railListeners = new Set<() => void>();

/** useSyncExternalStore needs a stable snapshot: the same array comes back until the stored value actually changes. */
function currentRailPins(): RailItemId[] {
  const next = railSessionChoice ?? loadRailPins();
  const key = next.join("\u0000");
  if (!railSnapshot || key !== railSnapshotKey) {
    railSnapshot = next;
    railSnapshotKey = key;
  }
  return railSnapshot;
}

function notifyRailPins(): void {
  for (const listener of railListeners) listener();
}

function onRailPinsStorage(event: StorageEvent): void {
  if (event.key !== RAIL_KEY && event.key !== null) return;
  try {
    if (event.storageArea && event.storageArea !== globalThis.localStorage) return;
  } catch {
    return;
  }
  railSessionChoice = undefined;
  railSnapshotKey = "";
  notifyRailPins();
}

function subscribeRailPins(listener: () => void): () => void {
  railListeners.add(listener);
  if (railListeners.size === 1 && typeof window !== "undefined") {
    window.addEventListener("storage", onRailPinsStorage);
  }
  return () => {
    railListeners.delete(listener);
    if (railListeners.size === 0 && typeof window !== "undefined") {
      window.removeEventListener("storage", onRailPinsStorage);
    }
  };
}

export function setRailPins(items: readonly RailItemId[]): void {
  const bounded = RAIL_CATALOG.filter((id) => items.includes(id));
  railSessionChoice = bounded;
  railSnapshot = bounded;
  railSnapshotKey = bounded.join("\u0000");
  saveRailPins(bounded);
  notifyRailPins();
}

export function toggleRailPinItem(id: RailItemId): void {
  setRailPins(toggleRailPin(currentRailPins(), id));
}

const SERVER_SNAPSHOT: RailItemId[] = [...RAIL_DEFAULT];

export function useRailPins(): RailItemId[] {
  return useSyncExternalStore(subscribeRailPins, currentRailPins, () => SERVER_SNAPSHOT);
}
