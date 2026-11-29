import { applySkinChoice, readSkinChoice, subscribeSkin, wearSkin } from "./skins";

export const UI_MODES = ["classic", "cloud"] as const;
export type UiMode = (typeof UI_MODES)[number];

export const DEFAULT_UI_MODE: UiMode = "classic";

const KEY = "whilo-ui-mode";

function isUiMode(value: unknown): value is UiMode {
  return (UI_MODES as readonly unknown[]).includes(value);
}

function getStore(): Storage | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

export function readUiMode(): UiMode {
  try {
    const stored = getStore()?.getItem(KEY);
    return isUiMode(stored) ? stored : DEFAULT_UI_MODE;
  } catch {
    return DEFAULT_UI_MODE;
  }
}

const listeners = new Set<() => void>();

export function subscribeUiMode(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notify(): void {
  for (const listener of listeners) listener();
}

function paintedSkin(): string | undefined {
  try {
    return typeof document === "undefined" ? undefined : document.documentElement?.dataset?.skin;
  } catch {
    return undefined;
  }
}

// Cloud wears Midnight without storing it: the person's skin choice survives for Classic.
function syncSkin(): void {
  if (readUiMode() === "cloud") {
    wearSkin("midnight");
    try {
      void window.ogb?.applySkin?.("midnight")?.catch(() => undefined);
    } catch {
    }
    return;
  }
  applySkinChoice(readSkinChoice());
}

// A skin pick made while Cloud holds the paint (the picker is hidden there, but other
// pages and the rail channel can still wear one) yields back to Midnight at once.
subscribeSkin(() => {
  if (readUiMode() === "cloud" && paintedSkin() !== "midnight") wearSkin("midnight");
});

export function applyUiMode(mode: UiMode): void {
  try {
    getStore()?.setItem(KEY, mode);
  } catch {
  }
  if (typeof document !== "undefined") {
    if (mode === DEFAULT_UI_MODE) delete document.documentElement.dataset.ui;
    else document.documentElement.dataset.ui = mode;
  }
  syncSkin();
  notify();
}
