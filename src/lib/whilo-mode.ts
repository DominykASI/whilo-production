import { useEffect, useState } from "react";

import { track } from "./analytics";
import { setAdvancedMode, useAdvancedMode } from "./interface-mode";

export type WhiloExperienceMode = "pets" | "dots";

const MODE_KEY = "whilo:mode";
export const WHILO_MODE_EVENT = "whilo:mode";

function normalizeMode(value: string | null | undefined): WhiloExperienceMode | null {
  if (value === "dots" || value === "pets") return value;
  return null;
}

/** The mode the user actually chose (URL ?mode or the stored key), or null when nothing has been chosen yet. */
function explicitWhiloMode(): WhiloExperienceMode | null {
  try {
    const param = normalizeMode(new URLSearchParams(window.location.search).get("mode"));
    if (param) return param;
  } catch {}
  try {
    const value = normalizeMode(localStorage.getItem(MODE_KEY));
    if (value) return value;
  } catch {}
  return null;
}

export function writeWhiloMode(mode: WhiloExperienceMode) {
  const previous = explicitWhiloMode();
  applyModeToInterface(mode);
  try {
    localStorage.setItem(MODE_KEY, mode);
  } catch {}
  try {
    window.dispatchEvent(new CustomEvent(WHILO_MODE_EVENT, { detail: { mode } }));
  } catch {}
  if (previous !== mode) track("mode_toggled", { from: previous ?? "default", to: mode });
}

/**
 * Dots is the complete Whilo interface and Pets is the focused companion one, which is exactly what the Advanced
 * interface toggle decides for the sidebar's tools. Keeping them in lockstep means switching to Dots reveals the full
 * tool set instead of an empty footer, and switching to Pets simplifies the app in one gesture.
 */
export function applyModeToInterface(mode: WhiloExperienceMode): void {
  setAdvancedMode(mode === "dots");
}

/**
 * On the hosted web app (no desktop bridge) Dots is the SolidJS Whilo app, served through
 * this server's `/dots` proxy — a full page load, not a localStorage flag. The packaged
 * desktop keeps Dots as its built-in advanced toolset: `window.ogb` (including a remote
 * client bridge) means this bundle's own Dots surface is the right one.
 */
export function dotsOpensWebApp(): boolean {
  return typeof window !== "undefined" && window.ogb == null;
}

/** Canonical Dots URL on this origin; the server proxies it to the SolidJS app. The path alone selects the surface — `?mode=dots` still works too. */
export const DOTS_WEB_URL = "/dots";

/** Canonical Pets URL on this origin; the same SPA bundle as "/" serves it. */
export const PETS_WEB_URL = "/pets";

/**
 * Settles the interface to the persisted mode before first paint, so a launch into `?mode=dots` (or a profile saved in
 * Dots while Advanced was still off) shows the full sidebar on the very first frame, not after a toggle. Does nothing
 * when the user never chose a mode, leaving the Advanced default for existing installs untouched.
 */
export function settleModeInterface(): void {
  const mode = explicitWhiloMode();
  if (mode) applyModeToInterface(mode);
}

/** Update ?mode in the current URL without reloading (keeps launch/deep-link state in sync). */
export function syncWhiloModeUrl(mode: WhiloExperienceMode) {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set("mode", mode);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  } catch {}
}

export function useWhiloMode(): WhiloExperienceMode {
  const advanced = useAdvancedMode();
  const [chosen, setChosen] = useState<WhiloExperienceMode | null>(explicitWhiloMode);
  useEffect(() => {
    const onMode = (event: Event) => {
      const next = (event as CustomEvent<{ mode?: WhiloExperienceMode }>).detail?.mode;
      if (next === "dots" || next === "pets") setChosen(next);
    };
    window.addEventListener(WHILO_MODE_EVENT, onMode as EventListener);
    return () => window.removeEventListener(WHILO_MODE_EVENT, onMode as EventListener);
  }, []);
  // Without an explicit choice the experience mirrors the Advanced interface, so an existing install (Advanced on, no
  // stored mode) still sees the full tool set instead of falling back to the focused Pets surface.
  return chosen ?? (advanced ? "dots" : "pets");
}

/**
 * Sidebar tools available per mode.
 * - dots: everything (full Whilo power: automations, agenda/routines, workflows, tasks, usage, library, boards/data, plans, marketplace, server cloud, files, web panels)
 * - pets: focused companion experience without heavy planning/ops surfaces (no Agenda, no Workflows/Rotinas, no Whiteboard/Sheets/Data, no Usage analytics, no Tasks board, no Server Cloud). Keeps chat/bots, apps, marketplace, plans, library, files, and team map.
 */
export const PETS_ALLOWED_TOOLS = new Set<string>([
  "apps",
  "team-map",
  "files",
  "library",
  "plans",
  "marketplace",
]);

export const DOTS_ONLY_TOOLS = new Set<string>([
  "whiteboard",
  "workflows",
  "agenda",
  "tasks",
  "usage",
  "sheets",
  "whilo-data",
  "server-cloud",
]);

export function toolAllowedInMode(toolId: string, mode: WhiloExperienceMode): boolean {
  if (mode === "dots") return true;
  if (DOTS_ONLY_TOOLS.has(toolId)) return false;
  return PETS_ALLOWED_TOOLS.has(toolId);
}

/** Views/surfaces that should not be opened directly in Pets mode. Messages and Inbox belong to Pets: a quick message
 * and what is waiting on you are the companion essentials, not Dots-only tools. */
export function viewAllowedInMode(activeView: string, mode: WhiloExperienceMode): boolean {
  if (mode === "dots") return true;
  return !["whiteboard", "workflows", "agenda", "tasks", "usage", "sheets", "whilo-data", "server-cloud", "routines", "missions", "drive", "scheduled"].includes(activeView);
}
