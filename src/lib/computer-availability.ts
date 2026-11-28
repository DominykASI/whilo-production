import { useEffect, useState } from "react";
import { api } from "@/state/api";
import { isDesktopRuntime } from "./runtime-capability";

/** One computer the person connected to this workspace: a desktop lending itself through /api/shared-computers. */
export interface ConnectedComputer {
  id: string;
  name: string;
  online: boolean;
  /** Still lent to this server; false once sharing was stopped for good. */
  lent: boolean;
}

function entry(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

/**
 * The computers GET /api/shared-computers answers that count as connected: every one online now, plus every known
 * one still lent (an offline lent computer still means the person connected it — it can wake). A 404 or an empty
 * answer means this server lends nothing, so nothing counts.
 */
export function connectedComputers(body: unknown): ConnectedComputer[] {
  const payload = entry(body);
  if (!payload) return [];
  const computers = new Map<string, ConnectedComputer>();
  const add = (value: unknown, fallbackOnline: boolean) => {
    const record = entry(value);
    if (!record) return;
    const id = typeof record.id === "string" && record.id ? record.id
      : typeof record.name === "string" && record.name ? record.name : null;
    if (!id) return;
    const previous = computers.get(id);
    computers.set(id, {
      id,
      name: typeof record.name === "string" && record.name ? record.name : previous?.name ?? id,
      online: (typeof record.online === "boolean" ? record.online : fallbackOnline) || previous?.online === true,
      lent: (typeof record.lent === "boolean" ? record.lent : true) && previous?.lent !== false,
    });
  };
  if (Array.isArray(payload.computers)) for (const computer of payload.computers) add(computer, true);
  if (Array.isArray(payload.known)) for (const computer of payload.known) add(computer, false);
  return [...computers.values()].filter((computer) => computer.online || computer.lent);
}

export type ComputerAvailability =
  /** The desktop shell: this computer may be drivable, whatever is lent. */
  | { kind: "desktop" }
  /** The answer is on its way; callers keep today's behaviour until it lands. */
  | { kind: "checking" }
  | { kind: "connected"; computers: ConnectedComputer[] }
  /** A web page with no computer connected: computer-use and CLI-on-your-computer actions cannot work. */
  | { kind: "none" };

export function computerAvailabilityFor(isDesktop: boolean, body: unknown): ComputerAvailability {
  if (isDesktop) return { kind: "desktop" };
  const computers = connectedComputers(body);
  return computers.length ? { kind: "connected", computers } : { kind: "none" };
}

export function useComputerAvailability(): ComputerAvailability {
  const [availability, setAvailability] = useState<ComputerAvailability>(() =>
    isDesktopRuntime() ? { kind: "desktop" } : { kind: "checking" });
  useEffect(() => {
    if (isDesktopRuntime()) {
      setAvailability({ kind: "desktop" });
      return;
    }
    let alive = true;
    void api("/api/shared-computers").then((body: unknown) => {
      if (alive) setAvailability(computerAvailabilityFor(false, body));
    }).catch(() => {
      if (alive) setAvailability({ kind: "none" });
    });
    return () => { alive = false; };
  }, []);
  return availability;
}
