import { describe, expect, it } from "vitest";
import { channelRefsOf, referencedId, resolveChannelRef, splitChannelRefs } from "@/lib/channel-refs";

const channels = [
  { id: "c1", name: "Eng" },
  { id: "c2", name: "design" },
];

describe("splitChannelRefs", () => {
  it("splits plain text into one part", () => {
    expect(splitChannelRefs("hello there")).toEqual([{ text: "hello there" }]);
  });

  it("finds a #name at a word start", () => {
    expect(splitChannelRefs("see #Eng.")).toEqual([{ text: "see " }, { text: "#Eng", name: "eng" }, { text: "." }]);
  });

  it("finds a #name after an opening paren", () => {
    expect(splitChannelRefs("(#design)")).toEqual([{ text: "(" }, { text: "#design", name: "design" }, { text: ")" }]);
  });

  it("does not treat a mid-word # as a reference", () => {
    expect(splitChannelRefs("a#b")).toEqual([{ text: "a#b" }]);
  });

  it("finds several references", () => {
    const parts = splitChannelRefs("#Eng and #design");
    expect(parts.filter((p) => p.name).map((p) => p.name)).toEqual(["eng", "design"]);
  });

  it("leaves a bare # alone", () => {
    expect(splitChannelRefs("# alone")).toEqual([{ text: "# alone" }]);
  });
});

describe("resolveChannelRef", () => {
  it("prefers the channel the message stored, even after a rename", () => {
    expect(resolveChannelRef("eng", { eng: "c1" }, [{ id: "c1", name: "Engineering" }])).toEqual({
      id: "c1",
      known: { id: "c1", name: "Engineering" },
    });
  });

  it("resolves by current name, ignoring case, when the message stored nothing", () => {
    expect(resolveChannelRef("design", undefined, channels)).toEqual({ id: "c2", known: channels[1] });
  });

  it("returns an id with no known channel when the reader cannot see it", () => {
    expect(resolveChannelRef("eng", { eng: "gone" }, channels)).toEqual({ id: "gone", known: null });
  });

  it("returns null for a name nothing matches", () => {
    expect(resolveChannelRef("ops", undefined, channels)).toBeNull();
  });
});

describe("channelRefsOf", () => {
  it("keeps a map of lowercase name to id", () => {
    expect(channelRefsOf({ channelRefs: { eng: "c1" } })).toEqual({ eng: "c1" });
  });
  it("returns the same empty object for a missing or malformed meta", () => {
    expect(channelRefsOf({})).toBe(channelRefsOf(null));
    expect(channelRefsOf({ channelRefs: [1, 2] })).toEqual({});
    expect(channelRefsOf({ channelRefs: { eng: 5 } })).toEqual({});
  });
});

describe("referencedId", () => {
  it("reads the id a message stored for a name", () => {
    expect(referencedId("Eng", { eng: "c1" })).toBe("c1");
    expect(referencedId("ops", { eng: "c1" })).toBeUndefined();
  });
});