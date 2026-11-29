import { describe, expect, it } from "vitest";

import {
  PALETTE_RECENTS_KEY,
  PALETTE_RECENTS_LIMIT,
  pushPaletteRecent,
  readPaletteRecents,
  writePaletteRecents,
  type PaletteRecent,
} from "./recents";

function memoryStore(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => { map.delete(key); },
    setItem: (key: string, value: string) => { map.set(key, value); },
  };
}

const bot = (id: string): PaletteRecent => ({ kind: "bot", id, title: id });
const thread = (id: string, ownerId = "b1"): PaletteRecent => ({ kind: "thread", id, ownerId, title: id });

describe("palette recents", () => {
  it("reads an empty list when nothing is stored", () => {
    expect(readPaletteRecents(memoryStore())).toEqual([]);
  });

  it("round-trips through storage and drops malformed entries", () => {
    const store = memoryStore();
    writePaletteRecents([bot("b1"), { kind: "bogus" } as unknown as PaletteRecent], store);
    expect(readPaletteRecents(store)).toEqual([bot("b1")]);
    expect(store.getItem(PALETTE_RECENTS_KEY)).toContain("b1");
  });

  it("moves a repeated entry to the front without duplicating it", () => {
    let list = pushPaletteRecent([], bot("b1"));
    list = pushPaletteRecent(list, bot("b2"));
    list = pushPaletteRecent(list, bot("b1"));
    expect(list.map((entry) => entry.id)).toEqual(["b1", "b2"]);
  });

  it("keeps the stored title when a repeat carries none", () => {
    let list = pushPaletteRecent([], { kind: "thread", id: "t1", ownerId: "b1", title: "Old name" });
    list = pushPaletteRecent(list, { kind: "thread", id: "t1", ownerId: "b1" });
    expect(list[0]?.title).toBe("Old name");
  });

  it("treats the same thread under different owners as distinct", () => {
    let list = pushPaletteRecent([], thread("t1", "b1"));
    list = pushPaletteRecent(list, thread("t1", "b2"));
    expect(list).toHaveLength(2);
  });

  it("caps the list at the limit, newest first", () => {
    let list: PaletteRecent[] = [];
    for (let index = 0; index < PALETTE_RECENTS_LIMIT + 3; index += 1) {
      list = pushPaletteRecent(list, bot(`b${index}`));
    }
    expect(list).toHaveLength(PALETTE_RECENTS_LIMIT);
    expect(list[0]?.id).toBe(`b${PALETTE_RECENTS_LIMIT + 2}`);
  });

  it("returns an empty list on corrupt JSON", () => {
    const store = memoryStore();
    store.setItem(PALETTE_RECENTS_KEY, "{not json");
    expect(readPaletteRecents(store)).toEqual([]);
  });
});
