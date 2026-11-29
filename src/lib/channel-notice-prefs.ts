import { useSyncExternalStore } from "react";
import {
  NOTICE_CATEGORY_KEYS,
  isNoticeCategoryKey,
  type NoticeCategoryKey,
} from "../../shared/notice-category-keys";

export type { NoticeCategoryKey } from "../../shared/notice-category-keys";
export { NOTICE_CATEGORY_KEYS, isNoticeCategoryKey };

export const CHANNEL_NOTICE_OVERRIDES_KEY = "whilo-channel-notice-overrides";

/** Per-channel notice overrides. A channel is absent or maps to an empty record when nothing is muted. */
export type ChannelNoticeOverrides = Partial<Record<NoticeCategoryKey, false>>;
export type ChannelNoticeMap = Record<string, ChannelNoticeOverrides>;

let sessionMap: ChannelNoticeMap | undefined;
const listeners = new Set<() => void>();

function storage(): Storage | undefined {
  try { return globalThis.localStorage; } catch { return undefined; }
}

function notify() { for (const listener of listeners) listener(); }

function cleanOverrides(raw: unknown): ChannelNoticeOverrides {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: ChannelNoticeOverrides = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (isNoticeCategoryKey(k) && v === false) out[k] = false;
  }
  return out;
}

export function readChannelNoticeMap(raw: unknown): ChannelNoticeMap {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: ChannelNoticeMap = {};
  for (const [channelId, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof channelId !== "string" || !channelId) continue;
    const cleaned = cleanOverrides(value);
    if (Object.keys(cleaned).length) out[channelId] = cleaned;
  }
  return out;
}

export function channelNoticeMap(): ChannelNoticeMap {
  if (sessionMap) return sessionMap;
  let raw: unknown;
  try {
    const text = storage()?.getItem(CHANNEL_NOTICE_OVERRIDES_KEY);
    raw = text ? JSON.parse(text) : undefined;
  } catch { raw = undefined; }
  sessionMap = readChannelNoticeMap(raw);
  return sessionMap;
}

function writeMap(next: ChannelNoticeMap) {
  sessionMap = next;
  try {
    const json = JSON.stringify(next);
    const local = storage();
    local?.setItem(CHANNEL_NOTICE_OVERRIDES_KEY, json);
    if (local?.getItem(CHANNEL_NOTICE_OVERRIDES_KEY) !== json) sessionMap = undefined;
  } catch { /* storage blocked: holds for this session */ }
  notify();
}

export function channelNoticeOverride(channelId: string, category: NoticeCategoryKey): boolean {
  const map = channelNoticeMap();
  return map[channelId]?.[category] !== false;
}

export function setChannelNoticeOverride(channelId: string, category: NoticeCategoryKey, on: boolean): void {
  const map = { ...channelNoticeMap() };
  const prev = { ...(map[channelId] ?? {}) };
  if (on) {
    delete prev[category];
  } else {
    prev[category] = false;
  }
  if (Object.keys(prev).length) map[channelId] = prev;
  else delete map[channelId];
  writeMap(map);
}

export function channelMutedCount(channelId: string): number {
  const o = channelNoticeMap()[channelId];
  if (!o) return 0;
  return NOTICE_CATEGORY_KEYS.filter((k) => o[k] === false).length;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useChannelNoticeMap(): ChannelNoticeMap {
  return useSyncExternalStore(subscribe, channelNoticeMap, () => ({}));
}

export function useChannelMutedCount(channelId: string): number {
  const map = useChannelNoticeMap();
  const o = map[channelId];
  if (!o) return 0;
  return NOTICE_CATEGORY_KEYS.filter((k) => o[k] === false).length;
}
