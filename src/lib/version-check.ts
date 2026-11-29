import { appVersion } from "./app-links";

/** `GET /api/updates/check` (server/routes/update-check.ts). Only `current` matters here: it is the
 * version of the code the server runs now, which for a bundled install is the same package.json the
 * page's `__APP_VERSION__` was built from — so a newer `current` is exactly what a refresh delivers. */
export interface VersionCheckAnswer {
  current?: string;
}

/** Numeric order on `v?x.y.z` release tags; a prerelease or anything unparseable is never newer.
 * Mirrors the core comparison of server/update-check.ts `isNewerVersion`. */
export function isNewerAppVersion(latest: string, current: string): boolean {
  const parse = (version: string) => {
    const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.exec(version.trim());
    return match ? match.slice(1, 4).map(Number) : null;
  };
  const a = parse(latest);
  const b = parse(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i]! > b[i]!;
  }
  return false;
}

export const UPDATE_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
const SNOOZE_KEY = "whilo.update-toast.snooze";

interface UpdateSnooze {
  version: string;
  until: number;
}

function readSnooze(): UpdateSnooze | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(SNOOZE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const { version, until } = parsed as Partial<UpdateSnooze>;
    return typeof version === "string" && typeof until === "number" ? { version, until } : null;
  } catch {
    return null;
  }
}

/** True while `version`'s dismissal is still inside its snooze window. */
export function updateSnoozed(version: string, now = Date.now()): boolean {
  const snooze = readSnooze();
  return snooze?.version === version && snooze.until > now;
}

/** Dismissal snoozes this version for UPDATE_SNOOZE_MS; a newer version is never covered by it. */
export function snoozeUpdate(version: string, now = Date.now()): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(SNOOZE_KEY, JSON.stringify({ version, until: now + UPDATE_SNOOZE_MS } satisfies UpdateSnooze));
  } catch {
    // Storage can be full or blocked; the toast then simply shows again next launch.
  }
}

/** The version a refresh would deliver when it is newer than the bundle this page runs; else null.
 * `latest` (the newest GitHub release) is deliberately not used: a release the server has not
 * deployed yet cannot be reached by refreshing. */
export function servedVersionUpdate(check: VersionCheckAnswer | null | undefined, bundle = appVersion()): string | null {
  if (!check?.current || bundle === "dev") return null;
  if (!isNewerAppVersion(check.current, bundle)) return null;
  return check.current.replace(/^v/, "");
}

/** What the toast should offer: a newer served version that is not inside its snooze. */
export function updateToastVersion(
  check: VersionCheckAnswer | null | undefined,
  bundle = appVersion(),
  now = Date.now(),
): string | null {
  const target = servedVersionUpdate(check, bundle);
  return target !== null && !updateSnoozed(target, now) ? target : null;
}
