import { describe, expect, it } from "vitest";

import { PERSON_SITE_SHORTCUTS } from "./person-sites";

describe("person site shortcuts", () => {
  it("offers the accounts a person drives by hand, each a secure site URL", () => {
    const ids = PERSON_SITE_SHORTCUTS.map((shortcut) => shortcut.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const shortcut of PERSON_SITE_SHORTCUTS) {
      expect(shortcut.label.length).toBeGreaterThan(0);
      expect(shortcut.url.startsWith("https://")).toBe(true);
    }
    for (const id of ["instagram", "tiktok", "reddit"]) {
      expect(ids).toContain(id);
    }
  });
});
