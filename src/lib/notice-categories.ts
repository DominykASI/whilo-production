import type { NotifyKind } from "../../shared/notification";

/**
 * Which kinds of notice reach the person, per device. The inbox keeps everything; these choose what becomes a
 * banner or a sound. Ported from the reference's `NoticePrefs` (one switch per kind), grouped over this app's
 * real `NotifyKind` wire values rather than the reference's vocabulary.
 */

export const NOTICE_CATEGORIES = ["needsYou", "replies", "mentions", "routines", "spend"] as const;

export type NoticeCategory = (typeof NOTICE_CATEGORIES)[number];

/** The notice kinds each category governs. Every `NotifyKind` belongs to exactly one, so none is unreachable. */
export const NOTICE_CATEGORY_KINDS: Record<NoticeCategory, readonly NotifyKind[]> = {
  needsYou: ["approval", "question", "sign-in", "secret", "incident", "turn-failed"],
  replies: ["done", "delegation-settled", "wait", "brief", "notice"],
  mentions: ["mention"],
  routines: ["routine-failed", "routine-deferred"],
  spend: ["spend"],
};

/** A category is on unless the person turned it off: silence is the explicit act, never the default. */
export type NoticeChoice = Record<NoticeCategory, boolean>;

/** Everything on. New categories start audible so a release never silently stops a notice. */
export function allNotices(): NoticeChoice {
  return Object.fromEntries(NOTICE_CATEGORIES.map((key) => [key, true])) as NoticeChoice;
}

/** Anything but a literal `false` is on: a value from another version must not mute a category. */
export function noticeOn(choice: NoticeChoice, category: NoticeCategory): boolean {
  return choice[category] !== false;
}

/** The category that governs a wire kind, or null for a kind this build does not know. */
export function categoryForKind(kind: string): NoticeCategory | null {
  for (const category of NOTICE_CATEGORIES) {
    if ((NOTICE_CATEGORY_KINDS[category] as readonly string[]).includes(kind)) return category;
  }
  return null;
}

/**
 * The stored map, cleaned: unknown keys dropped, a missing or malformed entry read as on. A field that is not an
 * object at all yields everything on, so a corrupted record never turns the person's notices off.
 */
export function readNoticeChoice(raw: unknown): NoticeChoice {
  const out = allNotices();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const map = raw as Record<string, unknown>;
  for (const category of NOTICE_CATEGORIES) {
    out[category] = map[category] !== false;
  }
  return out;
}

/** The record to store: only what differs from "on", so this stays readable as the default grows. */
export function noticeChoiceToStore(choice: NoticeChoice): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const category of NOTICE_CATEGORIES) {
    if (choice[category] === false) out[category] = false;
  }
  return out;
}

export function withNotice(choice: NoticeChoice, category: NoticeCategory, on: boolean): NoticeChoice {
  return { ...choice, [category]: on };
}

/** How many categories are silenced, for the settings row's subtitle. */
export function mutedCount(choice: NoticeChoice): number {
  return NOTICE_CATEGORIES.filter((category) => choice[category] === false).length;
}

/**
 * Does a notice of this wire kind get through? Kinds this build does not know (an older server, a newer client)
 * are never muted by a choice that never had them.
 */
export function noticeAllowed(choice: NoticeChoice, kind: string): boolean {
  const category = categoryForKind(kind);
  if (!category) return true;
  return choice[category] !== false;
}

/** The same question for a whole choice at once, for tests and for the settings preview. */
export function allowedKinds(choice: NoticeChoice): NotifyKind[] {
  return (Object.values(NOTICE_CATEGORY_KINDS).flat() as NotifyKind[]).filter((kind) => noticeAllowed(choice, kind));
}