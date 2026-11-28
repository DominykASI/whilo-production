export type TopbarSurface = "plans" | "server-cloud";

export const TOPBAR_SURFACE_KEY = "whilo.topbarSurface.v1";

function storage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

function isTopbarSurface(value: string | null | undefined): value is TopbarSurface {
  return value === "plans" || value === "server-cloud";
}

export function readTopbarSurface(): TopbarSurface | null {
  try {
    const stored = storage()?.getItem(TOPBAR_SURFACE_KEY);
    return isTopbarSurface(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function rememberTopbarSurface(view: string): void {
  if (!isTopbarSurface(view)) return;
  try {
    storage()?.setItem(TOPBAR_SURFACE_KEY, view);
  } catch {
  }
}
