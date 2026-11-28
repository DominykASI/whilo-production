import { useSyncExternalStore } from "react";

import type { LocaleKey } from "@/locales";

export type MobileNavItemId =
  | "chat"
  | "messages"
  | "inbox"
  | "workflows"
  | "tasks"
  | "usage"
  | "library"
  | "server-cloud"
  | "plans"
  | "automations"
  | "team-map"
  | "sheets"
  | "whilo-data"
  | "files"
  | "apps"
  | "marketplace"
  | "missions"
  | "drive"
  | "scheduled"
  | "store";

export const MOBILE_NAV_MAX_ITEMS = 4;

export const MOBILE_NAV_KEY = "whilo.mobileNav.v1";

export const MOBILE_NAV_CATALOG: readonly MobileNavItemId[] = [
  "chat",
  "messages",
  "inbox",
  "workflows",
  "tasks",
  "usage",
  "library",
  "server-cloud",
  "plans",
  "automations",
  "team-map",
  "sheets",
  "whilo-data",
  "files",
  "apps",
  "marketplace",
  "missions",
  "drive",
  "scheduled",
  "store",
];

export const MOBILE_NAV_DEFAULT: readonly MobileNavItemId[] = ["chat", "workflows", "automations", "store"];

export function mobileNavLabelKey(id: MobileNavItemId): LocaleKey {
  switch (id) {
    case "chat":
      return "mobileNav.chat";
    case "messages":
      return "messages.title";
    case "inbox":
      return "inbox.panel.title";
    case "plans":
      return "mobileNav.plans";
    case "store":
      return "mobileNav.store";
    case "apps":
      return "mobileNav.apps";
    case "marketplace":
      return "sidebar.nav.marketplace";
    case "files":
      return "mobileNav.files";
    case "automations":
      return "mobileNav.automations";
    case "team-map":
      return "mobileNav.teamMap";
    case "sheets":
      return "mobileNav.sheets";
    case "whilo-data":
      return "mobileNav.data";
    default:
      return `sidebar.nav.${id}` as LocaleKey;
  }
}

const KNOWN = new Set<string>(MOBILE_NAV_CATALOG);

const LEGACY_MOBILE_NAV: Record<string, MobileNavItemId> = {
  agenda: "automations",
  whiteboard: "workflows",
};

function migrateMobileItem(value: unknown): MobileNavItemId | null {
  if (typeof value !== "string") return null;
  if (KNOWN.has(value)) return value as MobileNavItemId;
  return LEGACY_MOBILE_NAV[value] ?? null;
}

export function parseMobileNav(value: string | null): MobileNavItemId[] {
  if (!value) return [...MOBILE_NAV_DEFAULT];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [...MOBILE_NAV_DEFAULT];
    const seen = new Set<MobileNavItemId>();
    for (const entry of parsed) {
      const id = migrateMobileItem(entry);
      if (id && !seen.has(id)) seen.add(id);
      if (seen.size >= MOBILE_NAV_MAX_ITEMS) break;
    }
    const items = [...seen];
    return items.length > 0 ? items : [...MOBILE_NAV_DEFAULT];
  } catch {
    return [...MOBILE_NAV_DEFAULT];
  }
}

export function loadMobileNav(storage?: Pick<Storage, "getItem"> | null): MobileNavItemId[] {
  try {
    const target = storage === undefined ? (globalThis.localStorage ?? null) : storage;
    return parseMobileNav(target?.getItem(MOBILE_NAV_KEY) ?? null);
  } catch {
    return [...MOBILE_NAV_DEFAULT];
  }
}

export function saveMobileNav(items: readonly MobileNavItemId[], storage?: Pick<Storage, "setItem"> | null): void {
  try {
    const target = storage === undefined ? (globalThis.localStorage ?? null) : storage;
    target?.setItem(MOBILE_NAV_KEY, JSON.stringify(items.slice(0, MOBILE_NAV_MAX_ITEMS)));
  } catch {
  }
}

/** Moves `id` to `to`, keeping the rest in order. Returns the same list when the move changes nothing. */
export function moveMobileNav(items: readonly MobileNavItemId[], id: MobileNavItemId, to: number): MobileNavItemId[] {
  const at = items.indexOf(id);
  if (at === -1) return [...items];
  const bounded = Math.max(0, Math.min(items.length - 1, to));
  if (at === bounded) return [...items];
  const next = [...items];
  next.splice(at, 1);
  next.splice(bounded, 0, id);
  return next;
}

/** Trades a slot for a new item: the chosen one takes `to`, the item that was there leaves. */
export function swapMobileNav(
  items: readonly MobileNavItemId[],
  id: MobileNavItemId,
  to: number,
): MobileNavItemId[] {
  const bounded = Math.max(0, Math.min(items.length - 1, to));
  const at = items.indexOf(id);
  if (at === bounded) return [...items];
  const next = [...items];
  if (at === -1) {
    next[bounded] = id;
    return next;
  }
  next.splice(at, 1);
  next.splice(bounded, 0, id);
  return next.slice(0, MOBILE_NAV_MAX_ITEMS);
}

let navSessionChoice: MobileNavItemId[] | undefined;
let navSnapshot: MobileNavItemId[] | undefined;
let navSnapshotKey = "";
const navListeners = new Set<() => void>();

/** useSyncExternalStore needs a stable snapshot: the same array comes back until the stored value actually changes. */
function currentMobileNav(): MobileNavItemId[] {
  const next = navSessionChoice ?? loadMobileNav();
  const key = next.join("\u0000");
  if (!navSnapshot || key !== navSnapshotKey) {
    navSnapshot = next;
    navSnapshotKey = key;
  }
  return navSnapshot;
}

function notifyMobileNav(): void {
  for (const listener of navListeners) listener();
}

function onMobileNavStorage(event: StorageEvent): void {
  if (event.key !== MOBILE_NAV_KEY && event.key !== null) return;
  try {
    if (event.storageArea && event.storageArea !== globalThis.localStorage) return;
  } catch {
    return;
  }
  navSessionChoice = undefined;
  navSnapshotKey = "";
  notifyMobileNav();
}

function subscribeMobileNav(listener: () => void): () => void {
  navListeners.add(listener);
  if (navListeners.size === 1 && typeof window !== "undefined") {
    window.addEventListener("storage", onMobileNavStorage);
  }
  return () => {
    navListeners.delete(listener);
    if (navListeners.size === 0 && typeof window !== "undefined") {
      window.removeEventListener("storage", onMobileNavStorage);
    }
  };
}

export function setMobileNav(items: readonly MobileNavItemId[]): void {
  const bounded = items.slice(0, MOBILE_NAV_MAX_ITEMS);
  navSessionChoice = bounded;
  navSnapshot = bounded;
  navSnapshotKey = bounded.join("\u0000");
  saveMobileNav(bounded);
  notifyMobileNav();
}

const SERVER_SNAPSHOT: MobileNavItemId[] = [...MOBILE_NAV_DEFAULT];

export function useMobileNav(): MobileNavItemId[] {
  return useSyncExternalStore(subscribeMobileNav, currentMobileNav, () => SERVER_SNAPSHOT);
}
