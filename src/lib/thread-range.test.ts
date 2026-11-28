import { describe, expect, it } from "vitest";
import {
  excludedRuns,
  moveEdge,
  pickRow,
  selectionInfo,
  stepEdge,
  suggestRange,
  type RangeMessage,
} from "@/lib/thread-range";

const at = (id: string, minute: number): RangeMessage => ({ id, at: new Date(Date.UTC(2026, 0, 1, 10, minute)).toISOString() });
const list = [at("m1", 0), at("m2", 2), at("m3", 4), at("m4", 6), at("m5", 8)];

describe("suggestRange", () => {
  it("runs forward from the clicked message while there is no pause", () => {
    expect(suggestRange(list, "m2")).toEqual({ firstId: "m2", lastId: "m5", ids: ["m2", "m3", "m4", "m5"] });
  });

  it("stops at a pause longer than the gap", () => {
    const spread = [at("a", 0), at("b", 2), at("c", 60)];
    expect(suggestRange(spread, "a")?.ids).toEqual(["a", "b"]);
  });

  it("stops at the max", () => {
    expect(suggestRange(list, "m1", { max: 2 })?.ids).toEqual(["m1", "m2"]);
  });

  it("returns null for an unknown message", () => {
    expect(suggestRange(list, "nope")).toBeNull();
  });
});

describe("selectionInfo", () => {
  it("counts the rows between the edges", () => {
    const info = selectionInfo(list, { a: "m2", b: "m4", excluded: new Set() });
    expect(info.count).toBe(3);
    expect(info.from).toBe(list[1].at);
    expect(info.to).toBe(list[3].at);
  });

  it("leaves out the excluded rows and separates them", () => {
    const info = selectionInfo(list, { a: "m1", b: "m4", excluded: new Set(["m2"]) });
    expect(info.included.map((m) => m.id)).toEqual(["m1", "m3", "m4"]);
    expect(info.left.map((m) => m.id)).toEqual(["m2"]);
  });

  it("is empty when the edges are out of order", () => {
    expect(selectionInfo(list, { a: "m4", b: "m1", excluded: new Set() }).count).toBe(0);
  });
});

describe("pickRow", () => {
  const sel = { a: "m2", b: "m4", excluded: new Set<string>() };

  it("moves the start when tapping before the range", () => {
    expect(pickRow(list, sel, "m1").a).toBe("m1");
  });

  it("moves the end when tapping after the range", () => {
    expect(pickRow(list, sel, "m5").b).toBe("m5");
  });

  it("toggles a row inside the range", () => {
    const once = pickRow(list, sel, "m3");
    expect(once.excluded.has("m3")).toBe(true);
    expect(pickRow(list, once, "m3").excluded.has("m3")).toBe(false);
  });
});

describe("moveEdge", () => {
  it("never lets an edge cross the other", () => {
    const sel = { a: "m2", b: "m4", excluded: new Set<string>() };
    expect(moveEdge(list, sel, "a", "m5").a).toBe("m4");
  });

  it("drops exclusions that fall outside the moved range", () => {
    const sel = { a: "m1", b: "m5", excluded: new Set(["m2"]) };
    expect(moveEdge(list, sel, "a", "m3").excluded.has("m2")).toBe(false);
  });
});

describe("stepEdge", () => {
  it("moves an edge one row with the arrow keys", () => {
    expect(stepEdge(list, { a: "m2", b: "m4", excluded: new Set() }, "b", 1).b).toBe("m5");
  });

  it("stays put at the ends of the list", () => {
    expect(stepEdge(list, { a: "m1", b: "m4", excluded: new Set() }, "a", -1).a).toBe("m1");
  });
});

describe("excludedRuns", () => {
  it("groups consecutive left-out rows under the first", () => {
    const { heads, hidden } = excludedRuns(list, { a: "m1", b: "m5", excluded: new Set(["m2", "m3"]) });
    expect(heads.get("m2")?.map((m) => m.id)).toEqual(["m2", "m3"]);
    expect([...hidden]).toEqual(["m3"]);
  });

  it("keeps an opened row visible", () => {
    const { hidden } = excludedRuns(list, { a: "m1", b: "m5", excluded: new Set(["m2"]) }, new Set(["m2"]));
    expect(hidden.has("m2")).toBe(false);
  });
});