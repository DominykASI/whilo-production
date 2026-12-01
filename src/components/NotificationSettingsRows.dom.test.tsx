import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { flushSync } from "react-dom";
import { NotificationRows } from "./NotificationSettingsRows";
import { initialState, StoreContext } from "@/state/store";
import { t } from "@/lib/i18n";
import { NOTICE_CATEGORIES } from "@/lib/notice-categories";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  localStorage.clear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  flushSync(() => root.unmount());
  container.remove();
  localStorage.clear();
});

const store = {
  state: initialState,
  dispatch: () => {},
  flushBotPatches: async () => null,
  refreshInstances: async () => {},
  refreshModels: async () => {},
} as never;

function withStore(children: ReactElement) {
  return createElement(StoreContext.Provider, { value: store, children });
}

function render(simple = false) {
  flushSync(() => root.render(withStore(createElement(NotificationRows, { simple }))));
}

/** The five category switches, found by the aria-label they take from their own copy. */
function categorySwitches(): HTMLButtonElement[] {
  const labels = new Set(NOTICE_CATEGORIES.map((c) => t(`settings.noticeCategories.${c}.title`)));
  return switches().filter((el) => labels.has(el.getAttribute("aria-label") ?? ""));
}

function switches(): HTMLButtonElement[] {
  return [...container.querySelectorAll<HTMLButtonElement>('[role="switch"]')];
}

describe("notice category rows", () => {
  it("shows one switch per category", () => {
    render();
    expect(categorySwitches()).toHaveLength(NOTICE_CATEGORIES.length);
  });

  it("starts every category turned on", () => {
    render();
    for (const el of categorySwitches()) expect(el.getAttribute("aria-checked")).toBe("true");
  });

  it("hides the category rows in the simple view", () => {
    render(true);
    expect(categorySwitches()).toHaveLength(0);
  });

  it("mutes a category when its switch is clicked, and persists only that one", () => {
    render();
    const target = categorySwitches().find((el) => el.getAttribute("aria-label") === t("settings.noticeCategories.mentions.title"));
    expect(target).toBeTruthy();
    flushSync(() => target!.click());
    expect(target!.getAttribute("aria-checked")).toBe("false");
    expect(JSON.parse(localStorage.getItem("whilo-notice-categories") ?? "{}")).toEqual({ mentions: false });
  });
});