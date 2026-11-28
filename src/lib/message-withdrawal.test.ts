import { describe, expect, it } from "vitest";

import {
  HISTORY_LIMIT,
  historyNewestFirst,
  isWithdrawn,
  mayWithdraw,
  tombstoneLine,
  visibleText,
  wasEdited,
  withEditHistory,
  withdrawalPatch,
} from "./message-withdrawal";

const line = (over: Partial<Parameters<typeof visibleText>[0]> = {}) => ({
  role: "user" as const, kind: "text" as const, text: "hello", at: 1, ...over,
});

describe("isWithdrawn / visibleText", () => {
  it("is not withdrawn without a marker", () => {
    expect(isWithdrawn(line())).toBe(false);
    expect(visibleText(line())).toBe("hello");
  });

  it("shows no words once withdrawn", () => {
    const gone = line({ deletedAt: 5 });
    expect(isWithdrawn(gone)).toBe(true);
    expect(visibleText(gone)).toBeNull();
  });

  it("treats a missing text as no words rather than an empty row", () => {
    expect(visibleText({ role: "user", kind: "text", at: 1 })).toBeNull();
  });
});

describe("mayWithdraw", () => {
  it("lets the author withdraw their own line", () => {
    expect(mayWithdraw(line(), { email: "a@b.co" }, "a@b.co")).toBe(true);
  });

  it("matches the author case-insensitively", () => {
    expect(mayWithdraw(line(), { email: "A@B.co" }, "a@b.co")).toBe(true);
  });

  it("refuses someone else's line", () => {
    expect(mayWithdraw(line(), { email: "x@y.co" }, "a@b.co")).toBe(false);
  });

  it("lets an admin withdraw in a room they moderate", () => {
    expect(mayWithdraw(line(), { email: "x@y.co", admin: true }, "a@b.co")).toBe(true);
  });

  it("never withdraws a bot line — that is the record, not a message", () => {
    expect(mayWithdraw({ ...line(), role: "bot" }, { email: "a@b.co", admin: true }, "a@b.co")).toBe(false);
  });

  it("refuses a line already withdrawn", () => {
    expect(mayWithdraw(line({ deletedAt: 3 }), { email: "a@b.co" }, "a@b.co")).toBe(false);
  });

  it("refuses a non-text line, which carries a card or a screen", () => {
    expect(mayWithdraw({ ...line(), kind: "widget" }, { email: "a@b.co" }, "a@b.co")).toBe(false);
  });

  it("refuses without a viewer or an author", () => {
    expect(mayWithdraw(line(), null, "a@b.co")).toBe(false);
    expect(mayWithdraw(line(), { email: "a@b.co" }, null)).toBe(false);
  });
});

describe("withdrawalPatch", () => {
  it("clears the words, the pictures, and the card, and marks the row", () => {
    expect(withdrawalPatch(9)).toEqual({ text: undefined, attachments: undefined, card: undefined, deletedAt: 9 });
  });
});

describe("withEditHistory", () => {
  it("records the previous words", () => {
    expect(withEditHistory(undefined, "first", 10)).toEqual([{ text: "first", at: 10 }]);
  });

  it("appends a second version after a first", () => {
    expect(withEditHistory([{ text: "first", at: 10 }], "second", 20)).toEqual([
      { text: "first", at: 10 },
      { text: "second", at: 20 },
    ]);
  });

  it("does not record the same words twice in a row", () => {
    expect(withEditHistory([{ text: "same", at: 10 }], "same", 20)).toEqual([{ text: "same", at: 10 }]);
  });

  it("ignores a whitespace-only difference", () => {
    expect(withEditHistory([{ text: "same", at: 10 }], "  same  ", 20)).toEqual([{ text: "same", at: 10 }]);
  });

  it("stores nothing for an empty previous body", () => {
    expect(withEditHistory(undefined, "", 10)).toBeUndefined();
    expect(withEditHistory([{ text: "x", at: 1 }], "   ", 10)).toEqual([{ text: "x", at: 1 }]);
  });

  it("drops the oldest versions past the limit", () => {
    const full = Array.from({ length: HISTORY_LIMIT }, (_, index) => ({ text: `v${index}`, at: index }));
    const next = withEditHistory(full, "newest", 99)!;
    expect(next).toHaveLength(HISTORY_LIMIT);
    expect(next[0]!.text).toBe("v1");
    expect(next[next.length - 1]!.text).toBe("newest");
  });
});

describe("wasEdited / historyNewestFirst / tombstoneLine", () => {
  it("marks a line with history as edited", () => {
    expect(wasEdited({ editHistory: [{ text: "a", at: 1 }] })).toBe(true);
    expect(wasEdited({})).toBe(false);
  });

  it("does not mark a withdrawn line as edited", () => {
    expect(wasEdited({ editHistory: [{ text: "a", at: 1 }], deletedAt: 2 })).toBe(false);
  });

  it("gives the newest version first", () => {
    expect(historyNewestFirst({ editHistory: [{ text: "a", at: 1 }, { text: "b", at: 2 }] })).toEqual([
      { text: "b", at: 2 },
      { text: "a", at: 1 },
    ]);
  });

  it("says who withdrew the line", () => {
    expect(tombstoneLine("you")).toBe("chat.withdrawnByYou");
    expect(tombstoneLine("other")).toBe("chat.withdrawnByOther");
  });
});