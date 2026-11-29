import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, WifiOff } from "lucide-react";

import { cloudAsleep, onCloudPower, pageHidden } from "@/lib/cloud-power";
import { t } from "@/lib/i18n";

export const HEALTH_PATH = "/api/health";
export const REACHABILITY_POLL_MS = 10_000;
export const REACHABILITY_TIMEOUT_MS = 5_000;
/** One timed-out poll can be a blip; two in a row means the app is not answering. */
const FAILURES_BEFORE_NOTICE = 2;

/** Any answer at all — even an error status — proves the app is reachable; only a fetch that never completes
 * (network down, server gone, request timed out) counts as unreachable. Plain fetch on purpose: going through
 * `api` would mark a sleeping Cloud awake for a check nobody asked for. */
export async function probeServerReachable(): Promise<boolean> {
  try {
    await fetch(HEALTH_PATH, { cache: "no-store", signal: AbortSignal.timeout(REACHABILITY_TIMEOUT_MS) });
    return true;
  } catch {
    return false;
  }
}

/** True while the app's server stops answering its health check. Polls pause for a hidden page, a sleeping Cloud
 * and a browser that reports itself offline (LiveConnectionStrip already says that); `retry` checks at once. */
export function useServerUnreachable(): { unreachable: boolean; retry: () => void } {
  const [unreachable, setUnreachable] = useState(false);
  const [asleep, setAsleep] = useState(cloudAsleep);
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine !== false);
  const failures = useRef(0);
  const probing = useRef(false);

  const probe = useCallback(async () => {
    if (probing.current || cloudAsleep() || pageHidden() || navigator.onLine === false) return;
    probing.current = true;
    try {
      if (await probeServerReachable()) {
        failures.current = 0;
        setUnreachable(false);
      } else {
        failures.current += 1;
        if (failures.current >= FAILURES_BEFORE_NOTICE) setUnreachable(true);
      }
    } finally {
      probing.current = false;
    }
  }, []);

  const retry = useCallback(() => {
    failures.current = 0;
    void probe();
  }, [probe]);

  useEffect(() => onCloudPower(setAsleep), []);
  useEffect(() => {
    const on = () => { setOnline(true); void probe(); };
    const off = () => { setOnline(false); setUnreachable(false); };
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, [probe]);
  useEffect(() => {
    const onVisible = () => { if (!pageHidden()) void probe(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [probe]);
  useEffect(() => {
    if (asleep) { setUnreachable(false); return; }
    void probe();
    const timer = setInterval(() => void probe(), REACHABILITY_POLL_MS);
    return () => clearInterval(timer);
  }, [asleep, probe]);

  return { unreachable: unreachable && online && !asleep, retry };
}

/** Slim strip shown while the app cannot reach its server: polls keep retrying in the background and the
 * button checks again now. Clears itself on the first answer. */
export function ConnectionStatus() {
  const { unreachable, retry } = useServerUnreachable();
  if (!unreachable) return null;
  return (
    <div role="status" data-connection-status="unreachable" className="flex flex-wrap items-center justify-center gap-2 border-b border-hairline/40 bg-panel px-3 py-1.5 text-[13px] text-ink-secondary">
      <Loader2 size={14} className="shrink-0 animate-spin" aria-hidden="true" />
      <WifiOff size={14} className="shrink-0" aria-hidden="true" />
      <span>{t("eb.connection.unreachable")}</span>
      <button type="button" onClick={retry} className="shrink-0 rounded px-2 py-1 text-ink underline underline-offset-2 hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-2">
        {t("eb.connection.retry")}
      </button>
    </div>
  );
}
