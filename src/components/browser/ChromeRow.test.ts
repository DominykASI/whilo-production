import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { setLocale } from "@/lib/i18n";
import { ChromeRow } from "./ChromeRow";

const props: ComponentProps<typeof ChromeRow> = {
  botName: "Scout", tabs: [], nav: { url: "about:blank", loading: false, canGoBack: false, canGoForward: false },
  connected: false, control: null, takeStatus: "", commandsReady: false, profileName: "Work", fullscreen: false, maximized: false, menu: null,
  onCommand: vi.fn(), onAddress: vi.fn(), onTake: vi.fn(), onHandBack: vi.fn(), onFullscreen: vi.fn(), onMaximize: vi.fn(), onProfiles: vi.fn(),
};

afterEach(() => setLocale("en"));

describe("browser window controls", () => {
  it.each([
    ["en", "Maximize (fill the app window)", "Full screen (whole display)", "Maximize", "Full screen"],
    ["pt-br", "Maximizar (ocupar a janela do app)", "Usar tela cheia (ocupar o monitor inteiro)", "Maximizar", "Tela cheia"],
  ])("distinguishes the app window from the whole display in %s", (locale, maximizeHint, fullscreenHint, maximize, fullscreen) => {
    setLocale(locale);
    const html = renderToStaticMarkup(createElement(ChromeRow, props));
    expect(html).toContain(`title="${maximizeHint}" aria-label="${maximize}"`);
    expect(html).toContain(`title="${fullscreenHint}" aria-label="${fullscreen}"`);
  });

  it.each([
    ["en", "Restore size", "Exit full screen"],
    ["pt-br", "Restaurar tamanho", "Sair da tela cheia"],
  ])("keeps restore and exit labels in %s", (locale, restore, exit) => {
    setLocale(locale);
    const html = renderToStaticMarkup(createElement(ChromeRow, { ...props, maximized: true, fullscreen: true }));
    expect(html).toContain(`title="${restore}" aria-label="${restore}"`);
    expect(html).toContain(`title="${exit}" aria-label="${exit}"`);
  });
});

describe("the person bar", () => {
  it("renders site shortcuts and the note only when given, disabled until commands are ready", () => {
    const plain = renderToStaticMarkup(createElement(ChromeRow, props));
    expect(plain).not.toContain("data-person-bar");

    const html = renderToStaticMarkup(createElement(ChromeRow, {
      ...props,
      commandsReady: true,
      shortcuts: [{ id: "instagram", label: "Instagram", url: "https://www.instagram.com/" }],
      note: "Logins stay in this profile.",
    }));
    expect(html).toContain("data-person-bar");
    expect(html).toContain(">Instagram</button>");
    expect(html).toContain("Logins stay in this profile.");
    expect(html).toMatch(/<button type="button" class="shrink-0 rounded-full[^>]*>Instagram<\/button>/);
  });

  it("disables the shortcuts while the browser is not ready for commands", () => {
    const html = renderToStaticMarkup(createElement(ChromeRow, {
      ...props,
      shortcuts: [{ id: "reddit", label: "Reddit", url: "https://www.reddit.com/" }],
    }));
    expect(html).toContain(">Reddit</button>");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Reddit<\/button>/);
  });
});
