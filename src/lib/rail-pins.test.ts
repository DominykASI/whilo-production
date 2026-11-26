import { describe, expect, it } from "vitest";

import {
  RAIL_CATALOG,
  RAIL_DEFAULT,
  RAIL_PETS_ITEMS,
  parseRailPins,
  pinRailItem,
  toggleRailPin,
  unpinRailItem,
} from "@/lib/rail-pins";

describe("rail pin catalog", () => {
  it("offers every sidebar surface once, with no duplicates", () => {
    expect(new Set(RAIL_CATALOG).size).toBe(RAIL_CATALOG.length);
    for (const id of ["automations", "team-map", "workflows", "tasks", "usage", "library", "sheets", "whilo-data", "plans", "marketplace", "server-cloud", "files"]) {
      expect(RAIL_CATALOG).toContain(id);
    }
    // merged away: agenda -> automations, whiteboard -> workflows
    expect(RAIL_CATALOG).not.toContain("agenda");
    expect(RAIL_CATALOG).not.toContain("whiteboard");
  });

  it("starts with the whole catalog pinned", () => {
    expect(RAIL_DEFAULT).toEqual([...RAIL_CATALOG]);
  });

  it("keeps the focused Pets items inside the catalog", () => {
    for (const id of RAIL_PETS_ITEMS) expect(RAIL_CATALOG).toContain(id);
  });

  it("pins a fresh item at the catalog's own place, not at the end", () => {
    expect(pinRailItem(["tasks", "usage"], "workflows")).toEqual(["workflows", "tasks", "usage"]);
  });

  it("leaves an already pinned item untouched", () => {
    expect(pinRailItem(["tasks", "usage"], "usage")).toEqual(["tasks", "usage"]);
  });

  it("unpins by removing the id, and toggles between both", () => {
    expect(unpinRailItem(["tasks", "usage"], "usage")).toEqual(["tasks"]);
    expect(toggleRailPin(["tasks"], "usage")).toEqual(["tasks", "usage"]);
    expect(toggleRailPin(["tasks", "usage"], "usage")).toEqual(["tasks"]);
  });

  it("parses a stored list in catalog order, dropping unknown ids and duplicates", () => {
    expect(parseRailPins(JSON.stringify(["usage", "bogus", "tasks", "usage"]))).toEqual(["tasks", "usage"]);
  });

  it("keeps an explicitly empty list empty, so hiding everything sticks", () => {
    expect(parseRailPins("[]")).toEqual([]);
  });

  it("falls back to the whole catalog when nothing is stored or the value is broken", () => {
    expect(parseRailPins(null)).toEqual([...RAIL_DEFAULT]);
    expect(parseRailPins("{oops")).toEqual([...RAIL_DEFAULT]);
  });
});
