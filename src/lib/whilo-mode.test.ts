import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => { values.set(key, value); }),
    removeItem: (key: string) => values.delete(key),
    clear: () => values.clear(),
  };
}

let local: ReturnType<typeof memoryStorage>;

async function fresh() {
  vi.resetModules();
  const mode = await import("./whilo-mode");
  const iface = await import("./interface-mode");
  return { ...mode, ...iface };
}

beforeEach(() => {
  local = memoryStorage();
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("window", Object.assign(new EventTarget(), { location: { search: "", href: "https://x/app" }, history: { replaceState: vi.fn() } }));
});
afterEach(() => vi.unstubAllGlobals());

describe("surface URLs", () => {
  it("uses clean path-based entries: /dots for the SolidJS app, /pets for this bundle", async () => {
    const m = await fresh();
    expect(m.DOTS_WEB_URL).toBe("/dots");
    expect(m.PETS_WEB_URL).toBe("/pets");
  });
});

describe("whilo experience mode drives the Advanced interface", () => {
  it("switching to Dots turns the Advanced interface on so the full tool set shows", async () => {
    const m = await fresh();
    m.settleAdvancedModeDefault();
    expect(m.readAdvancedMode()).toBe(false);
    m.writeWhiloMode("dots");
    expect(m.readAdvancedMode()).toBe(true);
    expect(local.getItem("whilo-advanced-mode")).toBe("1");
  });

  it("switching to Pets turns the Advanced interface off for the focused surface", async () => {
    const m = await fresh();
    m.writeWhiloMode("dots");
    expect(m.readAdvancedMode()).toBe(true);
    m.writeWhiloMode("pets");
    expect(m.readAdvancedMode()).toBe(false);
    expect(local.getItem("whilo-advanced-mode")).toBe("0");
  });

  it("settles a stored Dots profile to Advanced before first paint", async () => {
    local.setItem("whilo:mode", "dots");
    const m = await fresh();
    expect(m.readAdvancedMode()).toBe(false);
    m.settleModeInterface();
    expect(m.readAdvancedMode()).toBe(true);
  });

  it("honours a ?mode=dots deep link at boot even with no stored mode", async () => {
    (globalThis.window as unknown as { location: { search: string } }).location.search = "?mode=dots";
    const m = await fresh();
    m.settleModeInterface();
    expect(m.readAdvancedMode()).toBe(true);
  });

  it("leaves the existing-install Advanced default alone when no mode was ever chosen", async () => {
    local.setItem("whilo-skin", "lagoon");
    const m = await fresh();
    m.settleAdvancedModeDefault();
    expect(m.readAdvancedMode()).toBe(true);
    m.settleModeInterface();
    expect(m.readAdvancedMode()).toBe(true);
    expect(local.getItem("whilo:mode")).toBeNull();
  });
});
