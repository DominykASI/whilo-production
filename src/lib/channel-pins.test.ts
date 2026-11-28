// The pin rules are the whole decision surface of the pin bar, so they are tested exactly as they run: no React, no
// store, no messages rendered. A regression here would silently lose someone's pinned decision.
import { describe, expect, it } from "vitest";

import { hasPins, isPinned, MAX_PINS, pinAuthor, pinPreview, pinsOf, togglePin, type PinTarget } from "./channel-pins";

const message = (id: string, extra: Partial<PinTarget> = {}): PinTarget =>
  ({ id, role: "bot", kind: "text", text: `text ${id}`, ...extra }) as PinTarget;

describe("togglePin", () => {
  it("puts a newly pinned message first, so the bar shows what was just pinned", () => {
    expect(togglePin([], "a")).toEqual(["a"]);
    expect(togglePin(["a"], "b")).toEqual(["b", "a"]);
  });

  it("removes a message wherever it sits", () => {
    expect(togglePin(["c", "b", "a"], "b")).toEqual(["c", "a"]);
  });

  it("is idempotent for a message already pinned, never duplicating it", () => {
    expect(togglePin(["a", "b"], "a")).toEqual(["b"]);
  });

  it("works from an undefined list, which is how a channel that never pinned arrives", () => {
    expect(togglePin(undefined, "a")).toEqual(["a"]);
  });

  it("caps the list, dropping the oldest pin rather than growing without end", () => {
    const full = Array.from({ length: MAX_PINS }, (_, i) => `m${i}`);
    const next = togglePin(full, "fresh");
    expect(next).toHaveLength(MAX_PINS);
    expect(next[0]).toBe("fresh");
    expect(next).not.toContain(`m${MAX_PINS - 1}`);
  });
});

describe("pinsOf", () => {
  it("keeps the pin order, not the message order", () => {
    const messages = [message("a"), message("b"), message("c")];
    expect(pinsOf(["c", "a"], messages).map((m) => m.id)).toEqual(["c", "a"]);
  });

  it("drops ids that no longer resolve to a visible message", () => {
    expect(pinsOf(["gone", "a"], [message("a")]).map((m) => m.id)).toEqual(["a"]);
  });

  it("ignores activity and tool rows, which are not words anyone pins", () => {
    const messages = [message("a"), message("t", { kind: "tool" }), message("x", { kind: "activity" })];
    expect(pinsOf(["a", "t", "x"], messages).map((m) => m.id)).toEqual(["a"]);
  });

  it("is empty when there is no pin list", () => {
    expect(pinsOf(undefined, [message("a")])).toEqual([]);
    expect(pinsOf([], [message("a")])).toEqual([]);
  });
});

describe("isPinned", () => {
  it("answers from the list a channel actually holds", () => {
    expect(isPinned(["a", "b"], "b")).toBe(true);
    expect(isPinned(["a"], "b")).toBe(false);
    expect(isPinned(undefined, "a")).toBe(false);
  });
});

describe("pinPreview", () => {
  it("collapses whitespace so a pasted block stays one row", () => {
    expect(pinPreview(message("a", { text: "one\n\n  two   three" }))).toBe("one two three");
  });

  it("cuts long text with an ellipsis", () => {
    const long = "x".repeat(400);
    const preview = pinPreview(long ? message("a", { text: long }) : message("a"));
    expect(preview.length).toBe(120);
    expect(preview.endsWith("…")).toBe(true);
  });

  it("is empty for a message with no words, and the row says so separately", () => {
    expect(pinPreview(message("a", { text: "   " }))).toBe("");
    expect(pinPreview(message("a", { text: undefined }))).toBe("");
  });
});

describe("pinAuthor", () => {
  it("names the person for their own words", () => {
    expect(pinAuthor(message("a", { role: "user" }), "You", "A pet")).toBe("You");
  });

  it("names the pet that wrote it", () => {
    expect(pinAuthor(message("a", { from: { name: "Ember" } }), "You", "A pet")).toBe("Ember");
  });

  it("falls back when a pet's name is missing or blank", () => {
    expect(pinAuthor(message("a", { from: { name: "  " } }), "You", "A pet")).toBe("A pet");
    expect(pinAuthor(message("a"), "You", "A pet")).toBe("A pet");
  });
});

describe("hasPins", () => {
  it("is true only when something resolves", () => {
    expect(hasPins([])).toBe(false);
    expect(hasPins([message("a")])).toBe(true);
  });
});