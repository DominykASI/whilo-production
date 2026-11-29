import { nextCronRuns } from "../../shared/routine-schedule";
import type { RoutineSchedule } from "./routines";

const DAY_MS = 86_400_000;
const MAX_DATE_MS = 8_640_000_000_000_000;
const CLOCK_TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const INTERVAL_SEARCH_MS = 9 * DAY_MS;
const MAX_PREVIEW_RUNS = 3;

function clockMinutes(value: string): number | null {
  const match = CLOCK_TIME.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

type IntervalSchedule = Extract<RoutineSchedule, { type: "interval" }>;

function intervalAllowsOccurrence(schedule: IntervalSchedule, at: number): boolean {
  if (schedule.endsAt !== undefined && at > schedule.endsAt) return false;
  const date = new Date(at);
  if (schedule.weekdays && !schedule.weekdays.includes(date.getDay())) return false;
  if (schedule.window) {
    const minute = date.getHours() * 60 + date.getMinutes();
    const start = clockMinutes(schedule.window.start);
    const end = clockMinutes(schedule.window.end);
    if (start === null || end === null || minute < start || minute >= end) return false;
  }
  return true;
}

function intervalHasRestrictions(schedule: IntervalSchedule): boolean {
  return schedule.weekdays !== undefined || schedule.window !== undefined || schedule.endsAt !== undefined;
}

/** First allowed interval tick strictly after `after`; mirrors server/routine-intervals.ts. */
function nextIntervalAfter(schedule: IntervalSchedule, after: number): number | null {
  const intervalMs = schedule.everyMinutes * 60_000;
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) return null;
  let candidate: number | null;
  if (schedule.anchorAt > after) {
    candidate = schedule.anchorAt;
  } else {
    const steps = Math.floor((after - schedule.anchorAt) / intervalMs) + 1;
    candidate = schedule.anchorAt + steps * intervalMs;
  }
  if (!intervalHasRestrictions(schedule)) {
    return candidate !== null && Number.isSafeInteger(candidate) && candidate <= MAX_DATE_MS ? candidate : null;
  }
  const maxCandidates = Math.ceil(INTERVAL_SEARCH_MS / intervalMs) + 2;
  for (let checked = 0; candidate !== null && checked < maxCandidates; checked++) {
    if (schedule.endsAt !== undefined && candidate > schedule.endsAt) return null;
    if (intervalAllowsOccurrence(schedule, candidate)) return candidate;
    const next = candidate + intervalMs;
    candidate = Number.isSafeInteger(next) && next <= MAX_DATE_MS ? next : null;
  }
  return null;
}

function dailyRuns(schedule: Extract<RoutineSchedule, { type: "daily" }>, after: number, count: number): number[] {
  const [hour, minute] = schedule.time.split(":").map(Number);
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return [];
  const weekdays = new Set(schedule.weekdays);
  const runs: number[] = [];
  // Three runs of the sparsest weekly schedule land within a month; the cap only guards bad input.
  for (let offset = 0; offset < 800 && runs.length < count; offset++) {
    const date = new Date(after);
    date.setDate(date.getDate() + offset);
    date.setHours(hour, minute, 0, 0);
    const at = date.getTime();
    if (at > after && weekdays.has(date.getDay())) runs.push(at);
  }
  return runs;
}

/** Up to `count` strictly-future run times for schedules the editor can preview. `limit_reset` depends on the
 * engine's reset time, which the client cannot know, so it previews as empty. */
export function nextScheduleRuns(schedule: RoutineSchedule, after: number, count = MAX_PREVIEW_RUNS): number[] {
  if (!Number.isInteger(count) || count < 1) return [];
  if (schedule.type === "cron") {
    try {
      return nextCronRuns(schedule, after, Math.min(count, MAX_PREVIEW_RUNS));
    } catch {
      return [];
    }
  }
  if (schedule.type === "once") return schedule.at > after ? [schedule.at] : [];
  if (schedule.type === "daily") return dailyRuns(schedule, after, count);
  if (schedule.type === "interval") {
    const runs: number[] = [];
    let cursor = after;
    while (runs.length < count) {
      const next = nextIntervalAfter(schedule, cursor);
      if (next === null) break;
      runs.push(next);
      cursor = next;
    }
    return runs;
  }
  return [];
}
