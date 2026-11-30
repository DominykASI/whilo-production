import { describe, expect, it } from "vitest";

import {
  addCrmContact,
  adjacentStage,
  CRM_STORAGE_KEY,
  CRM_STAGES,
  crmStageCounts,
  filterCrmContacts,
  loadCrmState,
  moveCrmContact,
  persistCrmState,
  removeCrmContact,
  seedCrmState,
  updateCrmContact,
  type CrmState,
} from "./crm-store";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => { map.delete(key); },
    setItem: (key: string, value: string) => { map.set(key, value); },
  } as Storage;
}

const NOW = 1_800_000_000_000;

describe("crm-store", () => {
  it("seeds demo contacts across every stage", () => {
    const state = seedCrmState(NOW);
    expect(state.demo).toBe(true);
    expect(state.contacts.length).toBeGreaterThanOrEqual(4);
    const counts = crmStageCounts(state.contacts);
    for (const stage of CRM_STAGES) expect(counts[stage]).toBeGreaterThan(0);
    for (const contact of state.contacts) {
      expect(contact.id).toBeTruthy();
      expect(contact.name).toBeTruthy();
    }
  });

  it("loads a fresh seed when storage is empty and round-trips edits", () => {
    const storage = memoryStorage();
    const loaded = loadCrmState(storage, NOW);
    expect(loaded.contacts.length).toBeGreaterThan(0);
    const next = addCrmContact(loaded, { name: "Zé Teste", email: "ze@example.com", stage: "lead" }, NOW + 1);
    persistCrmState(next, storage);
    const reread = loadCrmState(storage, NOW + 2);
    expect(reread.contacts.some((contact) => contact.name === "Zé Teste")).toBe(true);
    expect(reread.activity.at(-1)?.kind).toBe("added");
    expect(JSON.parse(storage.getItem(CRM_STORAGE_KEY)!).version).toBe(1);
  });

  it("reseeds on corrupt payloads instead of crashing", () => {
    const storage = memoryStorage();
    storage.setItem(CRM_STORAGE_KEY, "{not json");
    expect(loadCrmState(storage, NOW).contacts.length).toBeGreaterThan(0);
    storage.setItem(CRM_STORAGE_KEY, JSON.stringify({ version: 2, contacts: [] }));
    expect(loadCrmState(storage, NOW).contacts.length).toBeGreaterThan(0);
  });

  it("keeps an emptied contact list instead of resurrecting the seed", () => {
    const storage = memoryStorage();
    let state: CrmState = loadCrmState(storage, NOW);
    for (const contact of state.contacts) state = removeCrmContact(state, contact.id, NOW + 1);
    expect(state.contacts).toHaveLength(0);
    persistCrmState(state, storage);
    expect(loadCrmState(storage, NOW + 2).contacts).toHaveLength(0);
  });

  it("records stage moves as stage activity and ignores no-ops", () => {
    const state = seedCrmState(NOW);
    const target = state.contacts[0]!;
    const moved = moveCrmContact(state, target.id, "customer", NOW + 5);
    const item = moved.activity.at(-1)!;
    expect(item.kind).toBe("stage");
    expect(item.detail).toContain("→");
    expect(moveCrmContact(moved, target.id, "customer", NOW + 6)).toBe(moved);
    expect(moveCrmContact(moved, "missing", "lead", NOW + 6)).toBe(moved);
  });

  it("updates fields, normalizes tags and drops unnamed contacts", () => {
    const state = seedCrmState(NOW);
    const target = state.contacts[0]!;
    const updated = updateCrmContact(state, target.id, {
      name: "Novo Nome", company: "X", email: "", phone: "", stage: target.stage,
      owner: "", tags: ["a", "a", " ", "b"], notes: "",
    }, NOW + 5);
    const contact = updated.contacts.find((candidate) => candidate.id === target.id)!;
    expect(contact.name).toBe("Novo Nome");
    expect(contact.tags).toEqual(["a", "b"]);
    expect(updateCrmContact(state, target.id, { name: "  " })).toBe(state);
    expect(addCrmContact(state, { name: "   " })).toBe(state);
  });

  it("removes contacts and logs the removal", () => {
    const state = seedCrmState(NOW);
    const target = state.contacts[0]!;
    const next = removeCrmContact(state, target.id, NOW + 9);
    expect(next.contacts.some((contact) => contact.id === target.id)).toBe(false);
    expect(next.activity.at(-1)).toMatchObject({ kind: "removed", contactName: target.name });
  });

  it("filters by query and stage", () => {
    const state = seedCrmState(NOW);
    const hits = filterCrmContacts(state.contacts, { query: "sorrisoclinica", stage: "all" });
    expect(hits.map((contact) => contact.name)).toContain("Ana Ribeiro");
    const staged = filterCrmContacts(state.contacts, { query: "", stage: "lead" });
    expect(staged.every((contact) => contact.stage === "lead")).toBe(true);
    expect(staged.length).toBe(crmStageCounts(state.contacts).lead);
    expect(filterCrmContacts(state.contacts, { query: "nomatch-xyz", stage: "all" })).toHaveLength(0);
  });

  it("walks stages in order with null at the ends", () => {
    expect(adjacentStage("lead", -1)).toBeNull();
    expect(adjacentStage("lead", 1)).toBe("qualified");
    expect(adjacentStage("customer", 1)).toBe("former");
    expect(adjacentStage("former", 1)).toBeNull();
  });
});
