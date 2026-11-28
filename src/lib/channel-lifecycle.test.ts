import { describe, expect, it } from "vitest";
import {
  UNDO_WINDOW_MS,
  canDeleteChannel,
  canUndoLeave,
  leaveKindFor,
  restorableArchived,
  undoWindowLabel,
} from "@/lib/channel-lifecycle";

describe("leaveKindFor", () => {
  it("offers an undo window on a channel anyone may rejoin", () => {
    expect(leaveKindFor({ accessMode: "public", isMember: true })).toBe("undo");
  });

  it("asks before leaving a channel limited to roles", () => {
    expect(leaveKindFor({ accessMode: "roles", audienceRoleIds: ["eng"], isMember: true })).toBe("confirm");
  });

  it("asks before leaving a private channel", () => {
    expect(leaveKindFor({ accessMode: "private", isMember: true })).toBe("confirm");
  });

  it("asks before an owner leaves, since they are the channel's administrator", () => {
    expect(leaveKindFor({ accessMode: "public", isMember: true, isOwner: true })).toBe("confirm");
  });

  it("has nothing to undo when the person is not in the channel", () => {
    expect(leaveKindFor({ accessMode: "public", isMember: false })).toBe("immediate");
  });
});

describe("canUndoLeave", () => {
  it("is true the moment the person leaves", () => {
    expect(canUndoLeave({ at: 1_000 }, 1_000)).toBe(true);
  });

  it("is true at the very edge of the window", () => {
    expect(canUndoLeave({ at: 1_000 }, 1_000 + UNDO_WINDOW_MS)).toBe(true);
  });

  it("is false one millisecond past the window", () => {
    expect(canUndoLeave({ at: 1_000 }, 1_000 + UNDO_WINDOW_MS + 1)).toBe(false);
  });

  it("is false for a clock that reads before the leave", () => {
    expect(canUndoLeave({ at: 1_000 }, 999)).toBe(false);
  });

  it("takes a window of its own", () => {
    expect(canUndoLeave({ at: 0 }, 500, 400)).toBe(false);
    expect(canUndoLeave({ at: 0 }, 300, 400)).toBe(true);
  });
});

describe("canDeleteChannel", () => {
  it("unlocks when an owner types the name exactly", () => {
    expect(canDeleteChannel({ typed: "#pricing", name: "#pricing", isOwner: true })).toEqual({ ok: true });
  });

  it("refuses while the field is still empty", () => {
    expect(canDeleteChannel({ typed: "   ", name: "#pricing", isOwner: true })).toEqual({ ok: false, reason: "blank" });
  });

  it("refuses a near miss in case", () => {
    expect(canDeleteChannel({ typed: "#Pricing", name: "#pricing", isOwner: true })).toEqual({
      ok: false,
      reason: "mismatch",
    });
  });

  it("refuses a near miss in spacing", () => {
    expect(canDeleteChannel({ typed: "#pricing ", name: "#pricing", isOwner: true })).toEqual({
      ok: false,
      reason: "mismatch",
    });
  });

  it("refuses anyone who does not own the channel, even with the right name", () => {
    expect(canDeleteChannel({ typed: "#pricing", name: "#pricing", isOwner: false })).toEqual({
      ok: false,
      reason: "notOwner",
    });
  });

  it("reports the empty field before the ownership, so a stranger is not told the name is wrong", () => {
    expect(canDeleteChannel({ typed: "", name: "#pricing", isOwner: false })).toEqual({ ok: false, reason: "blank" });
  });
});

describe("restorableArchived", () => {
  const items = [
    { groupId: "a", name: "#pricing", archivedAt: 1_000 },
    { groupId: "b", name: "#billing", archivedAt: 3_000 },
    { groupId: "c", name: "#pricing-old", archivedAt: 2_000 },
  ];

  it("puts the most recently archived first", () => {
    expect(restorableArchived(items).map((item) => item.groupId)).toEqual(["b", "c", "a"]);
  });

  it("narrows to matching names", () => {
    expect(restorableArchived(items, "pricing").map((item) => item.groupId)).toEqual(["c", "a"]);
  });

  it("ignores case and surrounding spaces in the query", () => {
    expect(restorableArchived(items, "  BILLING ").map((item) => item.groupId)).toEqual(["b"]);
  });

  it("keeps everything for a blank query", () => {
    expect(restorableArchived(items, "  ")).toHaveLength(3);
  });

  it("returns nothing for an empty archive", () => {
    expect(restorableArchived([])).toEqual([]);
  });

  it("does not reorder the caller's array", () => {
    const given = [...items];
    restorableArchived(given);
    expect(given.map((item) => item.groupId)).toEqual(["a", "b", "c"]);
  });
});

describe("undoWindowLabel", () => {
  it("is the whole number of seconds, with no words to translate", () => {
    expect(undoWindowLabel()).toBe("8");
  });

  it("rounds a window that is not a whole second", () => {
    expect(undoWindowLabel(8_600)).toBe("9");
  });
});