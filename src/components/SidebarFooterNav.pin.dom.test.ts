// @vitest-environment happy-dom
// The rail's pin, end to end: the "More" sheet opens, its pin toggles a row on and off the rail, and the choice is
// written to localStorage and restored on a fresh mount — the exact gesture openbot.run uses (row opens the surface,
// the pin alone decides what stays on the bar).
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setLocale } from "@/lib/i18n";
import { RAIL_KEY } from "@/lib/rail-pins";
import type { SidebarDensity } from "@/lib/sidebar-preferences";

const fixture = vi.hoisted(() => ({ advanced: true }));
vi.mock("@/lib/interface-mode", () => ({ useAdvancedMode: () => fixture.advanced, setAdvancedMode: () => {} }));

import { BotEditorStore, initialState, type AppState, type useStore } from "@/state/store";
import { SidebarFooterNav } from "./SidebarFooterNav";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement, root: Root;
async function render(density: SidebarDensity = "comfortable", state: Partial<AppState> = {}, rail = false) {
  const store = { state: { ...initialState, ...state }, dispatch: vi.fn() } as unknown as ReturnType<typeof useStore>;
  act(() => root.unmount());
  root = createRoot(host);
  await act(async () => root.render(createElement(BotEditorStore, { value: store, children: createElement(SidebarFooterNav, { density, rail }) })));
}
const onRail = (id: string) => host.querySelector(`[data-sidebar-nav="${id}"]`) !== null;
async function openSheet() {
  const more = host.querySelector<HTMLButtonElement>("[data-rail-more-button]")!;
  await act(async () => more.click());
}

beforeEach(() => {
  setLocale("en");
  document.documentElement.dataset.reducedMotion = "true";
  fixture.advanced = true;
  window.localStorage.clear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); delete document.documentElement.dataset.reducedMotion; });

it("starts with the whole catalog pinned, so every surface is on the bar", async () => {
  await render();
  for (const id of ["automations", "workflows", "library"]) expect(onRail(id)).toBe(true);
});

it("opens the More sheet, whose rows carry a pin checkbox per app", async () => {
  await render();
  expect(host.querySelector("[data-rail-pin-sheet]")).toBeNull();
  await openSheet();
  const sheet = host.querySelector("[data-rail-pin-sheet]")!;
  expect(sheet).toBeTruthy();
  const pin = sheet.querySelector<HTMLButtonElement>('[data-rail-pin="workflows"]')!;
  expect(pin.getAttribute("role")).toBe("menuitemcheckbox");
  expect(pin.getAttribute("aria-checked")).toBe("true");
  expect(pin.getAttribute("aria-label")).toBe("Unpin Workflows from the rail");
});

it("unpins on the pin alone: the app leaves the rail, the choice is stored, and the menu closes", async () => {
  await render();
  expect(onRail("workflows")).toBe(true);
  await openSheet();
  const pin = host.querySelector<HTMLButtonElement>('[data-rail-pin="workflows"]')!;
  await act(async () => pin.click());
  expect(onRail("workflows")).toBe(false);
  expect(JSON.parse(window.localStorage.getItem(RAIL_KEY)!)).not.toContain("workflows");
  expect(host.querySelector("[data-rail-pin-sheet]")).toBeNull();
});

it("pins back on, in the catalog's own place, and clears the stored list's membership", async () => {
  window.localStorage.setItem(RAIL_KEY, JSON.stringify(["automations", "library"]));
  await render();
  expect(onRail("workflows")).toBe(false);
  await openSheet();
  await act(async () => host.querySelector<HTMLButtonElement>('[data-rail-pin="workflows"]')!.click());
  expect(host.innerHTML.indexOf('data-sidebar-nav="workflows"')).toBeGreaterThan(host.innerHTML.indexOf('data-sidebar-nav="automations"'));
  expect(host.innerHTML.indexOf('data-sidebar-nav="workflows"')).toBeLessThan(host.innerHTML.indexOf('data-sidebar-nav="library"'));
});

it("restores the stored rail on a fresh mount, so a reload keeps the person's choice", async () => {
  window.localStorage.setItem(RAIL_KEY, JSON.stringify(["automations", "team-map"]));
  await render();
  await act(async () => { window.dispatchEvent(new StorageEvent("storage", { key: RAIL_KEY })); });
  expect(onRail("automations")).toBe(true);
  expect(onRail("workflows")).toBe(false);
  expect(onRail("files")).toBe(false);
});

it("treats an empty stored list as a deliberate empty rail, not a fresh install", async () => {
  window.localStorage.setItem(RAIL_KEY, JSON.stringify([]));
  await render();
  await act(async () => { window.dispatchEvent(new StorageEvent("storage", { key: RAIL_KEY })); });
  expect(onRail("automations")).toBe(false);
  expect(onRail("workflows")).toBe(false);
});

it("opens a row's surface from the sheet without toggling its pin", async () => {
  window.localStorage.setItem(RAIL_KEY, JSON.stringify(["automations"]));
  await render();
  await openSheet();
  const row = host.querySelector<HTMLButtonElement>('[data-rail-goto="workflows"]')!;
  expect(row.getAttribute("aria-current")).toBeNull();
  await act(async () => row.click());
  expect(JSON.parse(window.localStorage.getItem(RAIL_KEY)!)).toEqual(["automations"]);
});
