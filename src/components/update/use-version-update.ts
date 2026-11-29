import { useEffect, useState } from "react";

import { api } from "@/state/api";
import { appVersion } from "@/lib/app-links";
import { useUpdaterState } from "@/lib/updater";
import { snoozeUpdate, updateToastVersion, type VersionCheckAnswer } from "@/lib/version-check";
import { releaseHighlightsFor } from "@/lib/release-notes";

const RECHECK_MS = 30 * 60_000;

export interface PendingUpdate {
  version: string;
  notes: string[];
}

export interface VersionUpdate {
  update: PendingUpdate | null;
  /** Snoozes `update.version` for a week and hides the toast until then. */
  dismiss: () => void;
}

/**
 * Whether the server now serves a newer bundle than this page runs (`/api/updates/check`'s
 * `current` vs `__APP_VERSION__`). Checks on mount, every 30 minutes while the page is visible, and
 * whenever a hidden page shows again. Stays quiet while the packaged app's own updater banner owns
 * the same corner, and for a whole snooze window after a dismissal.
 */
export function useVersionUpdate(): VersionUpdate {
  const [target, setTarget] = useState<string | null>(null);
  const updater = useUpdaterState();
  const updaterBanner =
    updater !== null && ["downloaded", "installing", "handed-off", "error"].includes(updater.status);

  useEffect(() => {
    if (appVersion() === "dev") return;
    let alive = true;
    const check = () => {
      void api<VersionCheckAnswer>("/api/updates/check", { timeoutMs: 20_000, background: true })
        .then((answer) => {
          if (alive) setTarget(updateToastVersion(answer));
        })
        .catch(() => {});
    };
    check();
    const timer = setInterval(() => {
      if (!document.hidden) check();
    }, RECHECK_MS);
    const onVisible = () => {
      if (!document.hidden) check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return {
    update: updaterBanner || target === null ? null : { version: target, notes: releaseHighlightsFor(target) },
    dismiss: () => {
      if (target !== null) snoozeUpdate(target);
      setTarget(null);
    },
  };
}
