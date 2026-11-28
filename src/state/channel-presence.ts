// Who is in the channel right now, for the members column's dots. The app already pings the server on arrival
// (`lib/presence-client`); this reads the other direction — `GET /api/presence/channel/:id` — and answers which of the
// people the column already lists are here. Off a Team Cloud the server names only the machine's owner, so a personal
// Whilo falls back to every teammate it lists rather than showing everyone offline.
import { useEffect } from "react";
import { useSyncExternalStore } from "react";

import { api } from "./api";
import type { Presence } from "@/lib/member-groups";

/** A ping is due every `PRESENCE_MIN_INTERVAL_MS` (lib/presence-client), and a member is present for twice that
 *  (`shared/presence-directory` PRESENCE_TTL_MS). Refresh on half the shorter window so a dot appears and clears
 *  without waiting a full TTL. */
export const PRESENCE_REFRESH_MS = 30_000;

/** The member keys the server says are here. A key is the hashed person key the server uses for a session. */
export interface PresenceAnswer {
  present: readonly string[];
}

interface Snapshot {
  groupId: string | null;
  present: ReadonlySet<string>;
}

let snapshot: Snapshot = { groupId: null, present: new Set() };
const listeners = new Set<() => void>();

function publish(next: Snapshot): void {
  snapshot = next;
  for (const listener of listeners) listener();
}

export function currentChannelPresence(): Snapshot {
  return snapshot;
}

/**
 * Presence for the people in `groupId`. `keyOf` maps a teammate's email to the same member key the server answers with,
 * so the column can match its rows without knowing how the server hashes.
 */
export function useChannelPresence(groupId: string | null): ReadonlySet<string> {
  useEffect(() => {
    if (!groupId) return;
    let live = true;
    const read = async (): Promise<void> => {
      try {
        const answer = await api<PresenceAnswer>(`/api/presence/channel/${encodeURIComponent(groupId)}`, { background: true });
        if (!live) return;
        const present = new Set(Array.isArray(answer?.present) ? answer.present : []);
        if (snapshot.groupId === groupId && sameSet(snapshot.present, present)) return;
        publish({ groupId, present });
      } catch {
        if (live) publish({ groupId, present: new Set() });
      }
    };
    void read();
    const timer = globalThis.setInterval(() => void read(), PRESENCE_REFRESH_MS);
    return () => {
      live = false;
      globalThis.clearInterval(timer);
    };
  }, [groupId]);
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => (snapshot.groupId === groupId ? snapshot.present : EMPTY),
    () => EMPTY,
  );
}

const EMPTY: ReadonlySet<string> = new Set();

function sameSet(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false;
  for (const value of a) if (!b.has(value)) return false;
  return true;
}

/**
 * A person's presence dot from whether the server named them. `off` is the caller's verdict on people who are not on
 * the roster (an outside guest), which the directory never lists.
 */
export function presenceOf(present: ReadonlySet<string> | null, key: string, off: boolean): Presence {
  if (off) return "offline";
  if (present === null) return "online";
  return present.has(key) ? "online" : "offline";
}