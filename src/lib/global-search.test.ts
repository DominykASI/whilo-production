import { describe, expect, it } from "vitest";

import {
  GLOBAL_SEARCH_GROUP_LIMIT,
  globalSearchScore,
  matchGlobalGroups,
  matchGlobalItems,
  type GlobalSearchItem,
} from "./global-search";

const item = (id: string, title: string, extra: Partial<GlobalSearchItem> = {}): GlobalSearchItem => ({
  id,
  title,
  ...extra,
});

describe("globalSearchScore", () => {
  it("ranks a title prefix above a title substring above a secondary-field hit", () => {
    const prefix = item("a", "Billing export");
    const substring = item("b", "Export billing history");
    const secondary = item("c", "Archive", { keywords: "billing export" });
    expect(globalSearchScore(prefix, "bill")).toBe(0);
    expect(globalSearchScore(substring, "bill")).toBe(1);
    expect(globalSearchScore(secondary, "bill")).toBe(2);
  });

  it("requires every query term to appear somewhere", () => {
    const target = item("a", "Weekly report", { subtitle: "sends every monday" });
    expect(globalSearchScore(target, "weekly monday")).toBe(2);
    expect(globalSearchScore(target, "weekly friday")).toBeNull();
  });

  it("matches terms split across title and keywords", () => {
    const target = item("a", "Standup", { keywords: "daily sync team" });
    expect(globalSearchScore(target, "standup sync")).not.toBeNull();
  });

  it("falls back to a fuzzy subsequence of the title", () => {
    const target = item("a", "Invoice reconciler");
    expect(globalSearchScore(target, "invrcl")).toBe(3);
    expect(globalSearchScore(target, "invrxl")).toBeNull();
  });

  it("matches case-insensitively and ignores extra whitespace", () => {
    expect(globalSearchScore(item("a", "Team Roadmap"), "  TEAM   road ")).toBe(0);
  });
});

describe("matchGlobalItems", () => {
  const items = [
    item("1", "Alpha"),
    item("2", "Beta", { subtitle: "alpha notes" }),
    item("3", "Gamma"),
    item("4", "Alphabet soup"),
  ];

  it("returns the first items untouched when the query is empty", () => {
    expect(matchGlobalItems(items, "").map((entry) => entry.id)).toEqual(["1", "2", "3", "4"]);
  });

  it("orders prefix hits before substring hits before secondary hits", () => {
    const matched = matchGlobalItems(items, "alpha");
    expect(matched.map((entry) => entry.id)).toEqual(["1", "4", "2"]);
  });

  it("caps the group at the limit", () => {
    const many = Array.from({ length: 20 }, (_, index) => item(`${index}`, `match ${index}`));
    expect(matchGlobalItems(many, "match")).toHaveLength(GLOBAL_SEARCH_GROUP_LIMIT);
    expect(matchGlobalItems(many, "match", 3)).toHaveLength(3);
  });

  it("keeps original order inside the same score", () => {
    const matched = matchGlobalItems([item("x", "Alpha one"), item("y", "Alpha two")], "alpha");
    expect(matched.map((entry) => entry.id)).toEqual(["x", "y"]);
  });
});

describe("matchGlobalGroups", () => {
  it("drops empty groups and keeps the surviving order", () => {
    const groups = matchGlobalGroups(
      [
        { key: "sections", items: [item("s1", "Marketing")] },
        { key: "routines", items: [item("r1", "Standup")] },
        { key: "skills", items: [item("k1", " invoicing ")] },
      ],
      "invoic",
    );
    expect(groups).toEqual([{ key: "skills", items: [expect.objectContaining({ id: "k1" })] }]);
  });
});
