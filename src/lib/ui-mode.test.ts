import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applySkin } from "./skins";
import { DEFAULT_UI_MODE, UI_MODES, applyUiMode, readUiMode } from "./ui-mode";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const css = readFileSync(join(root, "styles.css"), "utf8");

function stubStorage() {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  vi.stubGlobal("document", { documentElement: { dataset: {} as DOMStringMap } });
  return store;
}

describe("ui mode", () => {
  beforeEach(() => stubStorage());
  afterEach(() => vi.unstubAllGlobals());

  it("defaults to classic and touches no attribute", () => {
    expect(DEFAULT_UI_MODE).toBe("classic");
    expect(UI_MODES).toEqual(["classic", "cloud"]);
    expect(readUiMode()).toBe("classic");
    applyUiMode(readUiMode());
    expect(document.documentElement.dataset.ui).toBeUndefined();
  });

  it("persists the choice and stamps data-ui", () => {
    applyUiMode("cloud");
    expect(document.documentElement.dataset.ui).toBe("cloud");
    expect(localStorage.getItem("whilo-ui-mode")).toBe("cloud");
    expect(readUiMode()).toBe("cloud");
    applyUiMode("classic");
    expect(document.documentElement.dataset.ui).toBeUndefined();
    expect(readUiMode()).toBe("classic");
  });

  it("wears Midnight in Cloud without touching the stored skin choice", () => {
    localStorage.setItem("whilo-skin", "atelier");
    applyUiMode("cloud");
    expect(document.documentElement.dataset.skin).toBe("midnight");
    expect(localStorage.getItem("whilo-skin")).toBe("atelier");
    applyUiMode("classic");
    expect(document.documentElement.dataset.ui).toBeUndefined();
    expect(document.documentElement.dataset.skin).toBe("atelier");
  });

  it("re-asserts Midnight when a skin is picked while Cloud is on", () => {
    applyUiMode("cloud");
    applySkin("pop");
    expect(document.documentElement.dataset.skin).toBe("midnight");
    expect(localStorage.getItem("whilo-skin")).toBe("pop");
  });

  it("ignores an unknown stored value", () => {
    localStorage.setItem("whilo-ui-mode", "neon");
    expect(readUiMode()).toBe("classic");
  });

  it("still applies a session choice when storage cannot be read or written", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => { throw new Error("blocked"); },
      setItem: () => { throw new Error("quota"); },
    });
    expect(readUiMode()).toBe("classic");
    expect(() => applyUiMode("cloud")).not.toThrow();
    expect(document.documentElement.dataset.ui).toBe("cloud");
    expect(document.documentElement.dataset.skin).toBe("midnight");
    applyUiMode("classic");
    expect(document.documentElement.dataset.ui).toBeUndefined();
  });
});

describe("cloud stylesheet scope", () => {
  const section = css.slice(css.indexOf(":root[data-ui=\"cloud\"]"));

  it("exists and scopes every rule under data-ui", () => {
    expect(section).toContain("[data-ui=\"cloud\"]");
    const selectors = [...section.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{/g)].map((m) => m[1]!.trim());
    expect(selectors.length).toBeGreaterThan(5);
    for (const selector of selectors) expect(selector).toContain("data-ui=\"cloud\"");
  });

  it("carries the ChatGPT-grade deltas", () => {
    expect(section).toMatch(/--chat-column-max:\s*48rem/);
    expect(section).toMatch(/\[data-ui="cloud"\] \[data-tour="composer"\] \{\s*box-shadow:\s*none/);
    expect(section).toMatch(/\[data-ui="cloud"\] \.glass-popup \{\s*border-radius:\s*28px/);
    expect(section).toMatch(/\[data-ui="cloud"\] \[data-sidebar-thread-row\]/);
    expect(section).toMatch(/cubic-bezier\(0\.23, 1, 0\.32, 1\)/);
  });
});
