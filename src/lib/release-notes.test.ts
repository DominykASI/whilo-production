import { describe, expect, it } from "vitest";

import { releaseHighlightsFor } from "./release-notes";

describe("releaseHighlightsFor", () => {
  it("lists up to three highlights for a known version, tag prefix tolerated", () => {
    const notes = releaseHighlightsFor("v0.1.146");
    expect(notes.length).toBeGreaterThan(0);
    expect(notes.length).toBeLessThanOrEqual(3);
    expect(releaseHighlightsFor("0.1.146")).toEqual(notes);
  });

  it("returns nothing for a version without an entry", () => {
    expect(releaseHighlightsFor("0.1.999")).toEqual([]);
    expect(releaseHighlightsFor("")).toEqual([]);
  });
});
