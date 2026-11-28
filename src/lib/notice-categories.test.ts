import { describe, expect, it } from "vitest";
import {
  NOTICE_CATEGORIES,
  NOTICE_CATEGORY_KINDS,
  allNotices,
  allowedKinds,
  categoryForKind,
  mutedCount,
  noticeAllowed,
  noticeChoiceToStore,
  noticeOn,
  readNoticeChoice,
  withNotice,
} from "./notice-categories";

const ALL_KINDS = [
  "approval",
  "question",
  "done",
  "routine-failed",
  "routine-deferred",
  "turn-failed",
  "incident",
  "sign-in",
  "secret",
  "delegation-settled",
  "mention",
  "spend",
  "brief",
  "wait",
  "notice",
];

describe("notice categories", () => {
  it("starts every category on", () => {
    const choice = allNotices();
    for (const category of NOTICE_CATEGORIES) expect(choice[category]).toBe(true);
  });

  it("places every wire kind in exactly one category: no notice is unreachable", () => {
    for (const kind of ALL_KINDS) {
      const owners = NOTICE_CATEGORIES.filter((category) =>
        (NOTICE_CATEGORY_KINDS[category] as readonly string[]).includes(kind),
      );
      expect(owners, `kind ${kind}`).toHaveLength(1);
    }
  });

  it("maps each known kind to its category", () => {
    expect(categoryForKind("approval")).toBe("needsYou");
    expect(categoryForKind("mention")).toBe("mentions");
    expect(categoryForKind("routine-failed")).toBe("routines");
    expect(categoryForKind("spend")).toBe("spend");
    expect(categoryForKind("done")).toBe("replies");
  });

  it("maps an unknown kind to no category, so a newer sender is never silenced", () => {
    expect(categoryForKind("brand-new-kind")).toBeNull();
    expect(noticeAllowed(allNotices(), "brand-new-kind")).toBe(true);
  });

  it("treats a category as on unless it is explicitly off", () => {
    const choice = allNotices();
    expect(noticeOn(choice, "mentions")).toBe(true);
    expect(noticeOn(withNotice(choice, "mentions", false), "mentions")).toBe(false);
  });

  it("reads a missing record as everything on", () => {
    expect(readNoticeChoice(undefined)).toEqual(allNotices());
    expect(readNoticeChoice(null)).toEqual(allNotices());
  });

  it("reads a corrupted record as everything on, never muting by accident", () => {
    expect(readNoticeChoice("nonsense")).toEqual(allNotices());
    expect(readNoticeChoice([1, 2, 3])).toEqual(allNotices());
    expect(readNoticeChoice(42)).toEqual(allNotices());
  });

  it("honours only the categories it knows, ignoring stranger keys", () => {
    const read = readNoticeChoice({ mentions: false, notACategory: false });
    expect(read.mentions).toBe(false);
    expect(read.replies).toBe(true);
    expect("notACategory" in read).toBe(false);
  });

  it("reads a non-boolean false-ish value as on: a version skew must not mute", () => {
    const read = readNoticeChoice({ mentions: 0, replies: "no", spend: null });
    expect(read.mentions).toBe(true);
    expect(read.replies).toBe(true);
    expect(read.spend).toBe(true);
  });

  it("stores only what differs from on", () => {
    const choice = withNotice(withNotice(allNotices(), "mentions", false), "spend", false);
    expect(noticeChoiceToStore(choice)).toEqual({ mentions: false, spend: false });
  });

  it("round-trips through storage and back", () => {
    const choice = withNotice(allNotices(), "spend", false);
    expect(readNoticeChoice(noticeChoiceToStore(choice))).toEqual(choice);
  });

  it("stores nothing when everything is on", () => {
    expect(noticeChoiceToStore(allNotices())).toEqual({});
  });

  it("counts the muted categories", () => {
    expect(mutedCount(allNotices())).toBe(0);
    expect(mutedCount(withNotice(withNotice(allNotices(), "replies", false), "mentions", false))).toBe(2);
  });

  it("mutes every kind under a muted category, and only those", () => {
    const allowed = allowedKinds(withNotice(allNotices(), "mentions", false));
    expect(allowed).not.toContain("mention");
    expect(allowed).toContain("approval");
    expect(allowed).toContain("done");
    expect(allowed).toHaveLength(ALL_KINDS.length - 1);
  });

  it("lets everything through when nothing is muted", () => {
    expect(allowedKinds(allNotices())).toHaveLength(ALL_KINDS.length);
  });

  it("does not mutate the choice it is given", () => {
    const choice = allNotices();
    withNotice(choice, "mentions", false);
    expect(choice.mentions).toBe(true);
  });
});