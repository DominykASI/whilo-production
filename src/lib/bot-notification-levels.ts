import { useSyncExternalStore } from "react";
import { categoryForKind, NOTICE_CATEGORIES, type NoticeCategory } from "./notice-categories";

/**
 * Per-agent notification levels, per device. The server decides what is worth a `notify` frame (and a bot whose
 * `notifications` flag is off sends none); this map chooses which of those frames become a banner or a sound on
 * this device. The notification inbox keeps every entry regardless — a level only quiets interruptions.
 *
 * Levels map onto the real notice categories (`notice-categories.ts`):
 * - `all`: every category.
 * - `mentions`: `needsYou` + `mentions` — only when the agent needs the person or names them.
 * - `completions`: `replies` — only when the agent finishes and reports back.
 * - `mute`: nothing from this agent.
 * `routines` and `spend` notices only pass at `all`; spend is workspace-scoped and always passes.
 */

export const BOT_NOTICE_LEVELS_KEY = "whilo-notif-levels";
export const BOT_NOTICE_LEVELS = ["all", "mentions", "completions", "mute"] as const;
export type BotNoticeLevel = (typeof BOT_NOTICE_LEVELS)[number];
export const DEFAULT_NOTICE_LEVEL: BotNoticeLevel = "all";

/** The stored record's key for the level new agents start with. */
export const DEFAULT_LEVEL_KEY = "default";

const LEVEL_CATEGORIES: Record<BotNoticeLevel, readonly NoticeCategory[]> = {
  all: NOTICE_CATEGORIES,
  mentions: ["needsYou", "mentions"],
  completions: ["replies"],
  mute: [],
};

export type BotNoticeLevelMap = Partial<Record<string, BotNoticeLevel>>;

let sessionMap: BotNoticeLevelMap | undefined;
const listeners = new Set<() => void>();

function storage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

function notify() {
  for (const listener of listeners) listener();
}

function isLevel(value: unknown): value is BotNoticeLevel {
  return typeof value === "string" && (BOT_NOTICE_LEVELS as readonly string[]).includes(value);
}

/** Reads the stored map once; unknown keys and values are dropped, an absent or corrupt record is empty. */
export function botNoticeLevelMap(): BotNoticeLevelMap {
  if (sessionMap) return sessionMap;
  let raw: unknown;
  try {
    const text = storage()?.getItem(BOT_NOTICE_LEVELS_KEY);
    raw = text ? JSON.parse(text) : undefined;
  } catch {
    raw = undefined;
  }
  const out: BotNoticeLevelMap = {};
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      if (key && isLevel(value)) out[key] = value;
    }
  }
  sessionMap = out;
  return out;
}

function writeMap(next: BotNoticeLevelMap) {
  sessionMap = next;
  try {
    const json = JSON.stringify(next);
    const local = storage();
    local?.setItem(BOT_NOTICE_LEVELS_KEY, json);
    if (local?.getItem(BOT_NOTICE_LEVELS_KEY) !== json) sessionMap = undefined;
  } catch {
    // Storage can be blocked; the choice still holds for this session.
  }
  notify();
}

/** The level an agent uses now: its own entry, else the default entry, else `all`. */
export function botNoticeLevel(botId: string): BotNoticeLevel {
  const map = botNoticeLevelMap();
  return map[botId] ?? map[DEFAULT_LEVEL_KEY] ?? DEFAULT_NOTICE_LEVEL;
}

/** `null` removes the agent's own level so it follows the default again. */
export function setBotNoticeLevel(botId: string, level: BotNoticeLevel | null): void {
  const next = { ...botNoticeLevelMap() };
  if (level === null) delete next[botId];
  else next[botId] = level;
  writeMap(next);
}

export function setDefaultBotNoticeLevel(level: BotNoticeLevel): void {
  writeMap({ ...botNoticeLevelMap(), [DEFAULT_LEVEL_KEY]: level });
}

/** Does a `notify` frame of this kind become a banner/sound for this agent on this device? */
export function botNoticeAllows(botId: string, kind: string): boolean {
  if (kind === "spend") return true;
  const level = botNoticeLevel(botId);
  if (level === "all") return true;
  if (level === "mute") return false;
  const allowed = LEVEL_CATEGORIES[level];
  const category = categoryForKind(kind);
  if (!category) return true;
  return (allowed as readonly NoticeCategory[]).includes(category);
}

function onStorage(event: StorageEvent) {
  if (event.key !== BOT_NOTICE_LEVELS_KEY && event.key !== null) return;
  if (event.storageArea && event.storageArea !== storage()) return;
  sessionMap = undefined;
  notify();
}

let watchingStorage = false;
function watchStorage(): void {
  if (watchingStorage || typeof window === "undefined") return;
  watchingStorage = true;
  window.addEventListener("storage", onStorage);
}

function subscribe(listener: () => void): () => void {
  watchStorage();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The whole stored map, for the settings UI. Changes in other tabs re-render through `storage`. */
export function useBotNoticeLevels(): BotNoticeLevelMap {
  return useSyncExternalStore(subscribe, botNoticeLevelMap, () => ({}));
}
