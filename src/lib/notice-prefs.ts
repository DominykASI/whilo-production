import { useSyncExternalStore } from "react";
import {
  allNotices,
  noticeChoiceToStore,
  readNoticeChoice,
  withNotice,
  type NoticeCategory,
  type NoticeChoice,
} from "./notice-categories";

const NOTICE_CHOICE_KEY = "whilo-notice-categories";

let sessionChoice: NoticeChoice | undefined;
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

/** Reads the stored map once; a corrupted or absent record is "everything on". */
export function noticeChoice(): NoticeChoice {
  if (sessionChoice) return sessionChoice;
  let raw: unknown;
  try {
    const text = storage()?.getItem(NOTICE_CHOICE_KEY);
    raw = text ? JSON.parse(text) : undefined;
  } catch {
    raw = undefined;
  }
  sessionChoice = readNoticeChoice(raw);
  return sessionChoice;
}

export function setNoticeChoice(category: NoticeCategory, on: boolean): void {
  const next = withNotice(noticeChoice(), category, on);
  sessionChoice = next;
  try {
    const local = storage();
    local?.setItem(NOTICE_CHOICE_KEY, JSON.stringify(noticeChoiceToStore(next)));
    if (local?.getItem(NOTICE_CHOICE_KEY) !== JSON.stringify(noticeChoiceToStore(next))) sessionChoice = undefined;
  } catch {
    // Storage can be blocked; the choice still holds for this session.
  }
  notify();
}

/** Turns every category back on — the "unmute everything" action. */
export function enableAllNotices(): void {
  sessionChoice = allNotices();
  try {
    storage()?.setItem(NOTICE_CHOICE_KEY, JSON.stringify(noticeChoiceToStore(sessionChoice)));
  } catch {
    // As above: a blocked store only limits persistence, not this session.
  }
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useNoticeChoice(): NoticeChoice {
  return useSyncExternalStore(subscribe, noticeChoice, allNotices);
}