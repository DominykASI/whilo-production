import { describe, expect, it } from "vitest";
import { TASK_TITLE_CHARS, canStartTask, taskRangeFor, taskSeedFrom, taskSeedFromRange, taskTitleFrom } from "@/lib/task-from-message";
import type { Message } from "@/state/store";

const msg = (text: string, extra: Partial<Message> = {}): Message => ({ id: "m1", role: "user", text, at: 1, ...extra } as Message);

describe("taskTitleFrom", () => {
  it("takes the first sentence", () => {
    expect(taskTitleFrom(msg("Ship the pricing page. Then fix the meter."))).toBe("Ship the pricing page.");
  });

  it("collapses whitespace and newlines", () => {
    expect(taskTitleFrom(msg("  Ship\n\n the pricing   page  "))).toBe("Ship the pricing page");
  });

  it("trims a long unbroken line to the cap with an ellipsis", () => {
    const title = taskTitleFrom(msg("x".repeat(300)));
    expect(title.length).toBeLessThanOrEqual(TASK_TITLE_CHARS);
    expect(title.endsWith("…")).toBe(true);
  });

  it("does not add an ellipsis when the first sentence already fits", () => {
    expect(taskTitleFrom(msg("Short one."))).toBe("Short one.");
  });

  it("returns an empty title for an empty message", () => {
    expect(taskTitleFrom(msg("   "))).toBe("");
  });
});

describe("taskSeedFrom", () => {
  it("quotes the origin message under who said it", () => {
    const seed = taskSeedFrom(msg("We need a pricing page"), "Ryan");
    expect(seed).toContain("Ryan said:");
    expect(seed).toContain("> We need a pricing page");
  });

  it("quotes every line so a multi-line message stays inside the blockquote", () => {
    const seed = taskSeedFrom(msg("line one\nline two"), "Ryan");
    expect(seed).toContain("> line one\n> line two");
  });

  it("falls back to a neutral lead when there is no author", () => {
    expect(taskSeedFrom(msg("hello"), "")).toContain("From the channel:");
  });

  it("returns nothing for an empty message", () => {
    expect(taskSeedFrom(msg("   "), "Ryan")).toBe("");
  });
});

describe("canStartTask", () => {
  it("allows a message with text in a channel", () => {
    expect(canStartTask(msg("hello"), { dm: false, remote: false })).toBe(true);
  });

  it("allows an attachment-only message", () => {
    expect(canStartTask(msg("", { attachments: [{ kind: "image", path: "p", mime: "image/png" }] }), { dm: false, remote: false })).toBe(true);
  });

  it("refuses an empty message", () => {
    expect(canStartTask(msg("  "), { dm: false, remote: false })).toBe(false);
  });

  it("refuses a bot-to-bot DM channel", () => {
    expect(canStartTask(msg("hello"), { dm: true, remote: false })).toBe(false);
  });

  it("refuses when the channel is remote-controlled", () => {
    expect(canStartTask(msg("hello"), { dm: false, remote: true })).toBe(false);
  });
});
describe("taskRangeFor", () => {
  const at = (minutes: number) => Date.parse("2026-11-28T10:00:00Z") + minutes * 60_000;
  const msg = (id: string, minutes: number, text = "hi") => ({ id, at: at(minutes), text, role: "user", kind: "text" }) as never;

  it("carries the clicked message and the conversation that follows it", () => {
    const list = [msg("a", 0), msg("b", 5), msg("c", 9)];
    expect(taskRangeFor(list, "a")).toEqual(["a", "b", "c"]);
  });

  it("stops at a long pause", () => {
    const list = [msg("a", 0), msg("b", 5), msg("c", 40)];
    expect(taskRangeFor(list, "a")).toEqual(["a", "b"]);
  });

  it("falls back to the clicked message when it is not in the list", () => {
    expect(taskRangeFor([msg("a", 0)], "zzz")).toEqual(["zzz"]);
  });
});

describe("taskSeedFromRange", () => {
  const message = (id: string, text: string, role: "user" | "bot" = "user") => ({ id, text, role }) as never;

  it("attributes every message in the range, in order", () => {
    const seed = taskSeedFromRange(
      [message("a", "first"), message("b", "second", "bot")],
      { ids: ["a", "b"] },
      (m) => (m.role === "user" ? "You" : "Nova"),
    );
    expect(seed).toContain("**You** — first");
    expect(seed).toContain("**Nova** — second");
    expect(seed.indexOf("first")).toBeLessThan(seed.indexOf("second"));
  });

  it("keeps only the included rows", () => {
    const seed = taskSeedFromRange([message("a", "kept"), message("b", "dropped")], { ids: ["a"] }, () => "You");
    expect(seed).toContain("kept");
    expect(seed).not.toContain("dropped");
  });

  it("is empty when nothing in the range says anything", () => {
    expect(taskSeedFromRange([message("a", "  ")], { ids: ["a"] }, () => "You")).toBe("");
  });
});
