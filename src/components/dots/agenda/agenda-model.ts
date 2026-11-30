import {
  calendarDaysFor,
  dayKey,
  dateOfKey,
  hourOf,
  monthStartKey,
  type CalendarView,
} from "@/lib/use-timezone";
import type { AgendaEntry } from "@/components/whilo-routines/AgendaPlanner";

export const DAY_MS = 86_400_000;
export const UPCOMING_LIMIT = 6;
export const DAY_CELL_LIMIT = { week: 4, month: 3 } as const;
/** How far past "now" the agenda pre-computes next runs for the "Next up" rail. */
export const AGENDA_HORIZON_DAYS = 21;

export interface AgendaRange {
  /** Day keys (YYYY-MM-DD in the agenda zone) the visible grid covers. */
  days: string[];
  /** Instant window handed to buildAgendaEntries, padded so edge days keep their runs. */
  from: number;
  to: number;
}

export function agendaRange(anchorKey: string, view: CalendarView, now: number): AgendaRange {
  const days = calendarDaysFor(anchorKey, view);
  const first = days[0] ?? anchorKey;
  const last = days[days.length - 1] ?? anchorKey;
  return {
    days,
    from: dateOfKey(first).getTime() - 12 * 3_600_000,
    to: Math.max(dateOfKey(last).getTime() + 36 * 3_600_000, now + AGENDA_HORIZON_DAYS * DAY_MS),
  };
}

export function groupEntriesByDay(entries: readonly AgendaEntry[], timeZone: string): Map<string, AgendaEntry[]> {
  const byDay = new Map<string, AgendaEntry[]>();
  for (const entry of entries) {
    const key = dayKey(Date.parse(entry.at), timeZone);
    const list = byDay.get(key);
    if (list) list.push(entry);
    else byDay.set(key, [entry]);
  }
  return byDay;
}

export interface HourGroup {
  hour: number;
  entries: AgendaEntry[];
}

/** Day-view sections: runs bucketed by their wall-clock hour in the agenda zone, earliest first. */
export function groupEntriesByHour(entries: readonly AgendaEntry[], timeZone: string): HourGroup[] {
  const byHour = new Map<number, AgendaEntry[]>();
  for (const entry of entries) {
    const hour = hourOf(Date.parse(entry.at), timeZone);
    const list = byHour.get(hour);
    if (list) list.push(entry);
    else byHour.set(hour, [entry]);
  }
  return [...byHour.entries()]
    .sort(([left], [right]) => left - right)
    .map(([hour, list]) => ({ hour, entries: list }));
}

export function upcomingEntries(entries: readonly AgendaEntry[], now: number, limit = UPCOMING_LIMIT): AgendaEntry[] {
  return entries.filter((entry) => entry.status === "active" && Date.parse(entry.at) >= now).slice(0, limit);
}

/** A month grid fills its first and last rows with days of the months next to it. */
export function isOutsideMonth(day: string, anchorKey: string): boolean {
  return monthStartKey(day) !== monthStartKey(anchorKey);
}

export function entryStatusCounts(entries: readonly { status: AgendaEntry["status"] }[]): Record<AgendaEntry["status"], number> {
  return entries.reduce<Record<AgendaEntry["status"], number>>(
    (counts, entry) => ({ ...counts, [entry.status]: counts[entry.status] + 1 }),
    { active: 0, paused: 0, completed: 0, failed: 0 },
  );
}
