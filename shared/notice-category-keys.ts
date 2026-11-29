// The channel notice categories: the five kinds of banner/sound a person can silence. Shared so the wire,
// server validation and client prefs all agree on the same names. The kind→category mapping lives in
// `src/lib/notice-categories.ts` because it depends on the full NotifyKind vocabulary.

export const NOTICE_CATEGORY_KEYS = ["needsYou", "replies", "mentions", "routines", "spend"] as const;

export type NoticeCategoryKey = (typeof NOTICE_CATEGORY_KEYS)[number];

export function isNoticeCategoryKey(value: unknown): value is NoticeCategoryKey {
  return typeof value === "string" && (NOTICE_CATEGORY_KEYS as readonly string[]).includes(value);
}
