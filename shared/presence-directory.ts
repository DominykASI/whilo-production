// Who is in a channel right now. The app already tells the server each arrival (`POST /api/presence/active`); what was
// missing is the other direction — a member asking who else is here. This is that answer, kept as pure data so the
// expiry rules can be tested without a clock or a server.

/** How stale an arrival may be and still count as being here. A ping is due every `PRESENCE_MIN_INTERVAL_MS`, so two
 * of them: one missed ping is not an absence, a member who closed the app stops appearing after the second. */
export const PRESENCE_TTL_MS = 2 * 60_000;

/** One member's last arrival, as the directory keeps it. */
export interface PresenceSeen {
  key: string;
  at: number;
}

/** Who was seen at or after `now - PRESENCE_TTL_MS`, newest first, one row per member. */
export function presentMembers(seen: Iterable<PresenceSeen>, now: number): PresenceSeen[] {
  const cutoff = now - PRESENCE_TTL_MS;
  const latest = new Map<string, number>();
  for (const entry of seen) {
    if (!(entry.at >= cutoff)) continue;
    const before = latest.get(entry.key);
    if (before === undefined || entry.at > before) latest.set(entry.key, entry.at);
  }
  return [...latest].map(([key, at]) => ({ key, at })).sort((a, b) => b.at - a.at || a.key.localeCompare(b.key));
}

/** A member's arrivals, with a new one recorded. Kept bounded: a member has one row, and the map is pruned to the
 * members still here so a long-running server does not accumulate everyone who ever opened the app. */
export class PresenceDirectory {
  private readonly seen = new Map<string, number>();

  /** Record an arrival. Returns true when this changed anything, so a caller can skip a broadcast on a redundant ping. */
  arrive(key: string, now: number): boolean {
    for (const [other, at] of this.seen) {
      if (!(at >= now - PRESENCE_TTL_MS)) this.seen.delete(other);
    }
    if (this.seen.get(key) === now) return false;
    this.seen.set(key, now);
    return true;
  }

  /** Forget a member outright: on leaving the team, presence must not outlive membership. */
  forget(key: string): void {
    this.seen.delete(key);
  }

  /** Who is here, newest first. */
  present(now: number): PresenceSeen[] {
    return presentMembers([...this.seen].map(([key, at]) => ({ key, at })), now);
  }
}

/**
 * The keys among `candidates` who are present. The channel decides who may be looked at, never the directory: a member
 * must not learn that someone outside a channel they can see is online. Order follows `present` (newest first).
 */
export function presentAmong(directory: PresenceSeen[], candidates: readonly string[]): string[] {
  const allowed = new Set(candidates);
  return directory.filter((entry) => allowed.has(entry.key)).map((entry) => entry.key);
}