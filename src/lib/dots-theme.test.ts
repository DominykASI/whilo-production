// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  applyDotsTheme,
  DOTS_THEME_ATTR,
  DOTS_TOKENS,
  isDotsThemeActive,
  removeDotsTheme,
} from "./dots-theme";

const css = readFileSync(join(process.cwd(), "src", "styles.css"), "utf8");

function kebab(name: string): string {
  return name.replace(/([a-z])([A-Z0-9])/g, "$1-$2").toLowerCase();
}

function cssDotsTokens(): Map<string, string> {
  const block = css.match(/\[data-dots-theme\]\s*\{([\s\S]*?)\n\}/);
  expect(block, "styles.css must declare a [data-dots-theme] block").toBeTruthy();
  const out = new Map<string, string>();
  for (const m of block![1].matchAll(/--dots-([a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    out.set(m[1], m[2].replace(/\s+/g, " ").trim());
  }
  return out;
}

afterEach(() => {
  document.documentElement.removeAttribute(DOTS_THEME_ATTR);
});

describe("dots theme tokens", () => {
  it("carries the openbot.run palette", () => {
    expect(DOTS_TOKENS.accent).toBe("#007cf7");
    expect(DOTS_TOKENS.bgCanvas).toBe("#1a1a1a");
    expect(DOTS_TOKENS.bgFrame).toBe("#0d0d0d");
    expect(DOTS_TOKENS.bgSurface).toBe("#212121");
    expect(DOTS_TOKENS.bgSurfaceRaised).toBe("#242424");
    expect(DOTS_TOKENS.textPrimary).toBe("#ffffff");
    expect(DOTS_TOKENS.success).toBe("#31cf76");
    expect(DOTS_TOKENS.warning).toBe("#ff9412");
    expect(DOTS_TOKENS.danger).toBe("#fd2f3b");
    expect(DOTS_TOKENS.radiusCard).toBe("14px");
    expect(DOTS_TOKENS.radiusBubble).toBe("22px");
    expect(DOTS_TOKENS.fontSans).toContain("Inter Variable");
  });

  it("mirrors every token as a --dots-* declaration in styles.css with the same value", () => {
    const declared = cssDotsTokens();
    for (const [key, value] of Object.entries(DOTS_TOKENS)) {
      const name = kebab(key);
      expect(declared.has(name), `missing --dots-${name} in styles.css`).toBe(true);
      expect(declared.get(name), `--dots-${name} drifted from DOTS_TOKENS.${key}`).toBe(
        value.replace(/\s+/g, " ").trim(),
      );
    }
  });

  it("re-declares the --color-* skin tokens the app consumes", () => {
    const block = css.match(/\[data-dots-theme\]\s*\{([\s\S]*?)\n\}/)![1];
    for (const token of [
      "--color-app",
      "--color-panel",
      "--color-raised",
      "--color-card",
      "--color-menu",
      "--color-inset",
      "--color-hairline",
      "--color-ink",
      "--color-ink-secondary",
      "--color-ink-tertiary",
      "--color-accent",
      "--color-accent-text",
      "--color-success",
      "--color-warning",
      "--color-danger",
      "--font-sans",
      "--radius-lg",
    ]) {
      expect(block, `missing ${token}`).toContain(`${token}:`);
    }
  });
});

describe("applyDotsTheme", () => {
  it("sets and removes data-dots-theme on <html>", () => {
    expect(isDotsThemeActive()).toBe(false);
    applyDotsTheme(true);
    expect(document.documentElement.hasAttribute(DOTS_THEME_ATTR)).toBe(true);
    expect(isDotsThemeActive()).toBe(true);
    removeDotsTheme();
    expect(isDotsThemeActive()).toBe(false);
  });

  it("is idempotent and safe to call with false when already off", () => {
    applyDotsTheme(false);
    expect(isDotsThemeActive()).toBe(false);
    applyDotsTheme(true);
    applyDotsTheme(true);
    expect(isDotsThemeActive()).toBe(true);
    applyDotsTheme(false);
    applyDotsTheme(false);
    expect(isDotsThemeActive()).toBe(false);
  });
});
