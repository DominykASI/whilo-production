// The chat schedule card's draft: a routine's RoutineSchedule as editable fields, and back.
// Mirrors the fields RoutineCalendarPage's editor edits, scoped to the schedule alone so a
// chat card can PATCH { schedule } without touching name, prompt or bots.
import type { LimitResetRepeat } from "../../shared/limit-reset";
import { nextCronRuns, type RoutineCronSchedule } from "../../shared/routine-schedule";
import { t } from "./i18n";
import {
  intervalAnchorForSave,
  nextIntervalForSave,
  toLocalDateInput,
  toLocalTimeInput,
} from "./routine-calendar";
import type { RoutineSchedule, RoutineScheduleInput } from "./routines";
import {
  cronChoiceFor,
  cronDraftFor,
  cronEditorValue,
  type CronDraft,
} from "@/components/routines/cron-editor";

export type ChatScheduleChoice =
  | "once"
  | "daily"
  | "weekdays"
  | "weekly"
  | "custom"
  | "interval"
  | "monthly"
  | "yearly"
  | "cron"
  | "limit_reset";

export type IntervalDayChoice = "every-day" | "weekdays" | "custom";
export type IntervalWindowChoice = "all-day" | "custom";
export type IntervalEndChoice = "never" | "on-date";

export interface ChatScheduleDraft {
  choice: ChatScheduleChoice;
  /** once: the run's instant. */
  at: number;
  /** daily family: local "HH:MM". */
  time: string;
  /** custom/weekly/interval-days: picked local weekdays (Sunday = 0). */
  weekdays: number[];
  everyMinutes: number;
  intervalAnchorAt: number;
  intervalDays: IntervalDayChoice;
  intervalWeekdays: number[];
  intervalWindow: IntervalWindowChoice;
  intervalWindowStart: string;
  intervalWindowEnd: string;
  intervalEnd: IntervalEndChoice;
  intervalEndDate: string;
  cronDraft: CronDraft;
  limitResetEngine: string;
  limitResetRepeat: LimitResetRepeat;
}

export type ChatScheduleBuild = { ok: true; schedule: RoutineScheduleInput } | { ok: false; error: string };

export interface ChatScheduleBuildOptions {
  now: number;
  /** The routine's stored schedule: an unchanged interval keeps its anchor. */
  current?: RoutineSchedule;
  /** The bot's engine, the limit-reset schedule's default. */
  botEngine?: string;
  /** First engine with a known limit, when the bot has none. */
  fallbackEngine?: string;
}

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS = [1, 2, 3, 4, 5];

const sameDays = (left: readonly number[] | undefined, right: readonly number[]) =>
  Boolean(left && left.length === right.length && left.every((day, index) => day === right[index]));

function intervalDaysOf(schedule: RoutineSchedule): IntervalDayChoice {
  if (schedule.type !== "interval" || !schedule.weekdays || schedule.weekdays.length === 7) return "every-day";
  return sameDays(schedule.weekdays, WEEKDAYS) ? "weekdays" : "custom";
}

function endOfLocalDate(dateInput: string): number {
  const date = new Date(`${dateInput}T00:00`);
  date.setHours(23, 59, 59, 999);
  return date.getTime();
}

/** A cron schedule's next run anchors its day/month picks; without one, now does. */
function cronAnchor(schedule: RoutineCronSchedule, now: number): number {
  try {
    return nextCronRuns(schedule, now, 1)[0] ?? now;
  } catch {
    return now;
  }
}

function baseDraft(now: number, botEngine = ""): ChatScheduleDraft {
  return {
    choice: "daily",
    at: now,
    time: toLocalTimeInput(now),
    weekdays: [new Date(now).getDay()],
    everyMinutes: 15,
    intervalAnchorAt: now,
    intervalDays: "every-day",
    intervalWeekdays: [...ALL_DAYS],
    intervalWindow: "all-day",
    intervalWindowStart: "09:00",
    intervalWindowEnd: "17:00",
    intervalEnd: "never",
    intervalEndDate: toLocalDateInput(now),
    cronDraft: cronDraftFor(undefined, now),
    limitResetEngine: botEngine,
    limitResetRepeat: "once",
  };
}

/** The editor's fields for a stored schedule; fields the schedule doesn't use keep harmless defaults. */
export function chatScheduleDraftFor(schedule: RoutineSchedule, now: number, botEngine = ""): ChatScheduleDraft {
  const draft = baseDraft(now, botEngine);
  draft.at = schedule.type === "once" ? schedule.at : now;
  if (schedule.type === "once") {
    draft.choice = "once";
    draft.time = toLocalTimeInput(schedule.at);
    draft.weekdays = [new Date(schedule.at).getDay()];
  } else if (schedule.type === "limit_reset") {
    draft.choice = "limit_reset";
    draft.limitResetEngine = schedule.engine;
    draft.limitResetRepeat = schedule.repeat;
  } else if (schedule.type === "interval") {
    draft.choice = "interval";
    draft.everyMinutes = schedule.everyMinutes;
    draft.intervalAnchorAt = schedule.anchorAt;
    draft.intervalDays = intervalDaysOf(schedule);
    draft.intervalWeekdays = schedule.weekdays ? [...schedule.weekdays].sort() : [...ALL_DAYS];
    draft.intervalWindow = schedule.window ? "custom" : "all-day";
    draft.intervalWindowStart = schedule.window?.start ?? "09:00";
    draft.intervalWindowEnd = schedule.window?.end ?? "17:00";
    draft.intervalEnd = schedule.endsAt != null ? "on-date" : "never";
    if (schedule.endsAt != null) draft.intervalEndDate = toLocalDateInput(schedule.endsAt);
  } else if (schedule.type === "cron") {
    draft.choice = cronChoiceFor(schedule);
    draft.cronDraft = cronDraftFor(schedule, cronAnchor(schedule, now));
  } else {
    draft.time = schedule.time;
    draft.weekdays = [...schedule.weekdays].sort();
    if (schedule.weekdays.length === 7) draft.choice = "daily";
    else if (sameDays(schedule.weekdays, WEEKDAYS)) draft.choice = "weekdays";
    else if (schedule.weekdays.length === 1) draft.choice = "weekly";
    else draft.choice = "custom";
  }
  return draft;
}

/** Draft → the PATCH body. `ok:false` keeps the person's edit on screen, like the full editor's invalid state. */
export function chatScheduleFor(draft: ChatScheduleDraft, options: ChatScheduleBuildOptions): ChatScheduleBuild {
  const { now, current, botEngine = "", fallbackEngine = "" } = options;
  const invalid = (error: string): ChatScheduleBuild => ({ ok: false, error });
  switch (draft.choice) {
    case "once": {
      if (!Number.isFinite(draft.at)) return invalid(t("routines.error.invalidSchedule"));
      return { ok: true, schedule: { type: "once", at: draft.at } };
    }
    case "daily":
    case "weekdays":
    case "weekly":
    case "custom": {
      if (!/^\d{2}:\d{2}$/.test(draft.time)) return invalid(t("routines.error.invalidSchedule"));
      const selected = draft.choice === "daily"
        ? ALL_DAYS
        : draft.choice === "weekdays"
          ? WEEKDAYS
          : draft.choice === "weekly"
            ? [draft.weekdays[0] ?? new Date(now).getDay()]
            : [...draft.weekdays].sort();
      if (!selected.length || selected.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) {
        return invalid(t("routines.interval.invalidDays"));
      }
      return { ok: true, schedule: { type: "daily", time: draft.time, weekdays: [...new Set(selected)].sort() } };
    }
    case "interval": {
      const minutes = draft.everyMinutes;
      if (!Number.isInteger(minutes) || minutes < 5 || minutes > 1_440) return invalid(t("routines.interval.invalidMinutes"));
      const existing = current?.type === "interval" ? current : undefined;
      const anchorAt = intervalAnchorForSave(now, minutes, existing);
      const weekdays = draft.intervalDays === "every-day"
        ? null
        : draft.intervalDays === "weekdays"
          ? [...WEEKDAYS]
          : [...new Set(draft.intervalWeekdays)].sort();
      if (draft.intervalDays === "custom" && !(weekdays as number[]).length) return invalid(t("routines.interval.invalidDays"));
      let window: { start: string; end: string } | null = null;
      if (draft.intervalWindow === "custom") {
        if (!draft.intervalWindowStart || !draft.intervalWindowEnd) return invalid(t("routines.interval.invalidWindow", { minutes }));
        const windowMinutes = new Date(`2000-01-01T${draft.intervalWindowEnd}`).getTime()
          - new Date(`2000-01-01T${draft.intervalWindowStart}`).getTime();
        if (!Number.isFinite(windowMinutes) || windowMinutes < minutes * 60_000) {
          return invalid(t("routines.interval.invalidWindow", { minutes }));
        }
        window = { start: draft.intervalWindowStart, end: draft.intervalWindowEnd };
      }
      let endsAt: number | null = null;
      if (draft.intervalEnd === "on-date") {
        endsAt = draft.intervalEndDate ? endOfLocalDate(draft.intervalEndDate) : Number.NaN;
        if (!Number.isSafeInteger(endsAt) || endsAt < nextIntervalForSave(now, minutes, existing)) {
          return invalid(t("routines.interval.endAfterFirstRun"));
        }
      }
      return {
        ok: true,
        schedule: {
          type: "interval", everyMinutes: minutes, anchorAt,
          weekdays, window, endsAt,
        },
      };
    }
    case "monthly":
    case "yearly":
    case "cron": {
      const built = cronEditorValue(draft.choice, draft.cronDraft, now);
      if (built.error || !built.schedule) return invalid(built.error || t("routines.error.invalidSchedule"));
      return { ok: true, schedule: built.schedule };
    }
    case "limit_reset": {
      const engine = draft.limitResetEngine || botEngine || fallbackEngine;
      if (!engine) return invalid(t("routines.error.invalidSchedule"));
      return { ok: true, schedule: { type: "limit_reset", engine, repeat: draft.limitResetRepeat } };
    }
  }
}
