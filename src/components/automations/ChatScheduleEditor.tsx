import { useEffect, useRef, useState } from "react";
import { Repeat2, X } from "lucide-react";

import { cn } from "@/lib/cn";
import { intlLocale, t } from "@/lib/i18n";
import { DAY_NAMES, dayName } from "@/lib/schedule-label";
import { fromLocalDateAndTime, toLocalDateInput, toLocalTimeInput } from "@/lib/routine-calendar";
import {
  chatScheduleDraftFor,
  chatScheduleFor,
  type ChatScheduleChoice,
  type ChatScheduleDraft,
} from "@/lib/chat-schedule";
import type { RoutineSchedule, RoutineScheduleInput } from "@/lib/routines";
import { CronScheduleFields } from "@/components/routines/CronScheduleFields";
import { cronEditorValue } from "@/components/routines/cron-editor";
import { LimitResetFields, type LimitResetChoice } from "@/components/routines/LimitResetFields";
import { useEngineLimits } from "@/lib/limit-resets";
import { Select } from "@/components/Select";

const fieldClass = "min-w-0 rounded-lg border border-hairline/50 bg-inset px-3 py-2 text-[13px] text-ink outline-none focus:border-accent [color-scheme:dark]";
const chipClass = "size-8 rounded-full text-[10px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";
const INTERVAL_PRESETS = [5, 10, 15, 30, 60];
const WEEKDAYS = [1, 2, 3, 4, 5];

export type ChatScheduleStatus = "idle" | "saving" | "saved" | "error";

export interface ChatScheduleEditorProps {
  /** The routine's stored schedule; a PATCH answer replaces it and the draft resyncs. */
  schedule: RoutineSchedule;
  botEngine?: string;
  /** Bumped each time the parent's save queue drains, so a draft never resyncs mid-queue. */
  settledTick: number;
  status: ChatScheduleStatus;
  errorText?: string;
  onCommit: (schedule: RoutineScheduleInput) => void;
  onClose: () => void;
}

const isCronPick = (choice: ChatScheduleChoice) => choice === "monthly" || choice === "yearly" || choice === "cron";

/**
 * The schedule half of a routine, edited inside the chat card. Discrete picks (the repeat
 * select, day chips, interval selects) save at once through `onCommit`; text fields save when
 * the edit ends (focus leaves the editor), like the routine editor's Save.
 */
export function ChatScheduleEditor({ schedule, botEngine = "", settledTick, status, errorText, onCommit, onClose }: ChatScheduleEditorProps) {
  const engineLimits = useEngineLimits();
  const fallbackEngine = engineLimits[0]?.engine ?? "";
  const [draft, setDraftState] = useState<ChatScheduleDraft>(() => chatScheduleDraftFor(schedule, Date.now(), botEngine));
  const [localError, setLocalError] = useState("");
  // Text fields update the draft without committing; the wrapper's blur commits them.
  const pendingEdit = useRef(false);
  const draftRef = useRef(draft);
  const scheduleRef = useRef(schedule);
  scheduleRef.current = schedule;
  draftRef.current = draft;

  const options = () => ({ now: Date.now(), current: scheduleRef.current, botEngine, fallbackEngine });


  const apply = (next: ChatScheduleDraft, commit: boolean) => {
    draftRef.current = next;
    setDraftState(next);
    if (!commit) {
      pendingEdit.current = true;
      return;
    }
    pendingEdit.current = false;
    const built = chatScheduleFor(next, options());
    if (!built.ok) {
      setLocalError(built.error);
      return;
    }
    setLocalError("");
    onCommit(built.schedule);
  };

  // A stored schedule that changed under the card (this card's own save landing, or another
  // surface) becomes the draft again — unless a text edit is still open or saves are in flight,
  // when an older PATCH answer must not replace the schedule that is saving now.
  useEffect(() => {
    if (pendingEdit.current || status === "saving") return;
    setDraftState(chatScheduleDraftFor(schedule, Date.now(), botEngine));
    setLocalError("");
    // settledTick re-runs this after the save queue drains, when `schedule` may be unchanged.
  }, [schedule, settledTick, status, botEngine]);

  const commitNow = () => {
    if (!pendingEdit.current) return;
    apply(draftRef.current, true);
  };

  const cron = cronEditorValue(draft.choice as "monthly" | "yearly" | "cron", draft.cronDraft, Date.now());
  const intervalWindowInvalid = draft.choice === "interval" && draft.intervalWindow === "custom"
    && draft.intervalWindowStart && draft.intervalWindowEnd
    && new Date(`2000-01-01T${draft.intervalWindowEnd}`).getTime() - new Date(`2000-01-01T${draft.intervalWindowStart}`).getTime() < draft.everyMinutes * 60_000;

  const dayChips = (selected: number[], onPick: (day: number) => void) => (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("routines.interval.customDays")}>
      {DAY_NAMES.map((_, day) => {
        const on = selected.includes(day);
        return (
          <button
            key={day}
            type="button"
            aria-pressed={on}
            aria-label={t(on ? "routines.interval.daySelected" : "routines.interval.dayNotSelected", { day: dayName(day) })}
            onClick={() => onPick(day)}
            className={cn(chipClass, on ? "bg-accent text-white" : "bg-inset text-ink-secondary hover:bg-raised hover:text-ink")}
          >
            {dayName(day).charAt(0).toLocaleUpperCase(intlLocale())}
          </button>
        );
      })}
    </div>
  );


  return (
    <div
      className="mt-2 border-t border-hairline/40 pt-2.5"
      onBlur={(event) => {
        // Focus moved within the editor keeps the draft open; leaving it ends the edit and saves.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) commitNow();
      }}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12px] text-ink-secondary">
        <Repeat2 size={13} className="shrink-0" />
        <Select
          aria-label={t("routines.editor.repeat")}
          value={draft.choice}
          onChange={(event) => {
            const choice = event.target.value as ChatScheduleChoice;
            const next = { ...draftRef.current, choice };
            // Switching to "once" needs a future instant: tomorrow at the draft's time.
            if (choice === "once" && next.at <= Date.now()) {
              const tomorrow = new Date(Date.now() + 24 * 60 * 60_000);
              tomorrow.setHours(Number(next.time.slice(0, 2)) || 0, Number(next.time.slice(3)) || 0, 0, 0);
              next.at = tomorrow.getTime();
            }
            apply(next, true);
          }}
        >
          <option value="once">{t("routines.repeat.none")}</option>
          <option value="daily">{t("routines.repeat.dailyOption")}</option>
          <option value="weekdays">{t("routines.repeat.weekdaysOption")}</option>
          <option value="weekly">{t("routines.repeat.weekly")}</option>
          <option value="custom">{t("routines.repeat.selectedWeekdays")}</option>
          <option value="interval">{t("routines.repeat.interval")}</option>
          <option value="monthly">{t("routines.repeat.monthly")}</option>
          <option value="yearly">{t("routines.repeat.yearly")}</option>
          <option value="cron">{t("routines.repeat.customCron")}</option>
          <option value="limit_reset">{t("routines.limitReset.option")}</option>
        </Select>
        <button type="button" onClick={onClose} aria-label={t("common.close")} className="ms-auto rounded-md p-1 text-ink-tertiary hover:bg-inset hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
          <X size={14} />
        </button>
      </div>

      <div className="mt-2 space-y-2.5">
        {draft.choice === "once" && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label={t("automations.cardSchedule.date")}
              value={toLocalDateInput(draft.at)}
              onChange={(event) => {
                // A cleared picker keeps the last instant; NaN would break the controlled value.
                if (!event.target.value) return;
                const at = fromLocalDateAndTime(event.target.value, toLocalTimeInput(draftRef.current.at), draftRef.current.at);
                apply({ ...draftRef.current, at, time: toLocalTimeInput(at) }, true);
              }}
              className={cn(fieldClass, "h-8 text-[12px]")}
            />
            <input
              type="time"
              step={300}
              aria-label={t("automations.cardSchedule.time")}
              value={toLocalTimeInput(draft.at)}
              onChange={(event) => {
                if (!event.target.value) return;
                const at = fromLocalDateAndTime(toLocalDateInput(draftRef.current.at), event.target.value, draftRef.current.at);
                apply({ ...draftRef.current, at, time: toLocalTimeInput(at) }, true);
              }}
              className={cn(fieldClass, "h-8 text-[12px]")}
            />
          </div>
        )}

        {(draft.choice === "daily" || draft.choice === "weekdays" || draft.choice === "weekly" || draft.choice === "custom") && (
          <div className="space-y-2">
            <input
              type="time"
              step={300}
              aria-label={t("automations.cardSchedule.time")}
              value={draft.time}
              onChange={(event) => apply({ ...draftRef.current, time: event.target.value }, true)}
              className={cn(fieldClass, "h-8 w-28 text-[12px]")}
            />
            {(draft.choice === "weekly" || draft.choice === "custom") && dayChips(
              draft.choice === "weekly" ? [draft.weekdays[0] ?? new Date().getDay()] : draft.weekdays,
              (day) => {
                if (draftRef.current.choice === "weekly") apply({ ...draftRef.current, weekdays: [day] }, true);
                else {
                  const current = draftRef.current.weekdays;
                  const next = current.includes(day)
                    ? (current.length === 1 ? current : current.filter((value) => value !== day))
                    : [...current, day].sort();
                  apply({ ...draftRef.current, weekdays: next }, true);
                }
              },
            )}
          </div>
        )}

        {draft.choice === "interval" && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-ink">{t("routines.interval.runsEvery")}</span>
              <Select
                aria-label={t("routines.interval.howOften")}
                value={INTERVAL_PRESETS.includes(draft.everyMinutes) ? String(draft.everyMinutes) : "custom"}
                onChange={(event) => {
                  const minutes = event.target.value === "custom" ? 0 : Number(event.target.value);
                  apply({ ...draftRef.current, everyMinutes: minutes }, true);
                }}
              >
                {INTERVAL_PRESETS.map((minutes) => <option key={minutes} value={minutes}>{minutes}</option>)}
                <option value="custom">{t("routines.interval.custom")}</option>
              </Select>
              {!INTERVAL_PRESETS.includes(draft.everyMinutes) && (
                <input
                  type="number"
                  min={5}
                  max={1_440}
                  step={1}
                  aria-label={t("routines.interval.customMinutes")}
                  value={draft.everyMinutes || ""}
                  onChange={(event) => apply({ ...draftRef.current, everyMinutes: Number(event.target.value) }, false)}
                  className={cn(fieldClass, "h-8 w-20 text-[12px] tabular-nums")}
                />
              )}
              <span>{t("routines.interval.minutesUnit")}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-ink">{t("routines.interval.on")}</span>
              <Select
                aria-label={t("routines.interval.daysLabel")}
                value={draft.intervalDays}
                onChange={(event) => {
                  const days = event.target.value as typeof draft.intervalDays;
                  const next = { ...draftRef.current, intervalDays: days };
                  if (days === "custom" && draftRef.current.intervalDays !== "custom") next.intervalWeekdays = [...WEEKDAYS];
                  apply(next, true);
                }}
              >
                <option value="every-day">{t("routines.repeat.daily")}</option>
                <option value="weekdays">{t("routines.repeat.weekdays")}</option>
                <option value="custom">{t("routines.interval.custom")}</option>
              </Select>
              {draft.intervalDays === "custom" && dayChips(draft.intervalWeekdays, (day) => {
                const current = draftRef.current.intervalWeekdays;
                const next = current.includes(day)
                  ? (current.length === 1 ? current : current.filter((value) => value !== day))
                  : [...current, day].sort();
                apply({ ...draftRef.current, intervalWeekdays: next }, true);
              })}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-ink">{t("routines.interval.during")}</span>
              <Select
                aria-label={t("routines.interval.hoursLabel")}
                value={draft.intervalWindow}
                onChange={(event) => apply({ ...draftRef.current, intervalWindow: event.target.value as typeof draft.intervalWindow }, true)}
              >
                <option value="all-day">{t("routines.interval.allDay")}</option>
                <option value="custom">{t("routines.interval.customHours")}</option>
              </Select>
              {draft.intervalWindow === "custom" && (
                <span className="inline-flex items-center gap-1.5">
                  <input type="time" step={300} aria-label={t("routines.interval.windowStart")} value={draft.intervalWindowStart} onChange={(event) => apply({ ...draftRef.current, intervalWindowStart: event.target.value }, true)} className={cn(fieldClass, "h-8 text-[12px]")} />
                  <span className="text-ink-tertiary">{t("routines.interval.and")}</span>
                  <input type="time" step={300} aria-label={t("routines.interval.windowEnd")} value={draft.intervalWindowEnd} onChange={(event) => apply({ ...draftRef.current, intervalWindowEnd: event.target.value }, true)} className={cn(fieldClass, "h-8 text-[12px]")} />
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-ink">{t("routines.interval.ends")}</span>
              <Select
                aria-label={t("routines.interval.endsLabel")}
                value={draft.intervalEnd}
                onChange={(event) => apply({ ...draftRef.current, intervalEnd: event.target.value as typeof draft.intervalEnd }, true)}
              >
                <option value="never">{t("routines.interval.never")}</option>
                <option value="on-date">{t("routines.interval.onDate")}</option>
              </Select>
              {draft.intervalEnd === "on-date" && (
                <input type="date" aria-label={t("routines.interval.endDate")} value={draft.intervalEndDate} onChange={(event) => apply({ ...draftRef.current, intervalEndDate: event.target.value }, true)} className={cn(fieldClass, "h-8 text-[12px]")} />
              )}
            </div>
            {intervalWindowInvalid && <p role="alert" className="text-[12px] text-danger">{t("routines.interval.invalidWindow", { minutes: draft.everyMinutes })}</p>}
          </div>
        )}

        {isCronPick(draft.choice) && (
          <CronScheduleFields
            choice={draft.choice as "monthly" | "yearly" | "cron"}
            value={draft.cronDraft}
            onChange={(cronDraft) => apply({ ...draftRef.current, cronDraft }, false)}
            runs={cron.runs}
            error={cron.error}
          />
        )}

        {draft.choice === "limit_reset" && (
          <LimitResetFields
            value={{ engine: draft.limitResetEngine, repeat: draft.limitResetRepeat } satisfies LimitResetChoice}
            botEngine={botEngine || undefined}
            onChange={(next) => apply({ ...draftRef.current, limitResetEngine: next.engine, limitResetRepeat: next.repeat }, true)}
          />
        )}
      </div>

      {(localError || errorText) && <p role="alert" className="mt-1.5 text-[12px] text-danger">{localError || errorText}</p>}
      {!localError && !errorText && status === "saving" && <p className="mt-1.5 text-[12px] text-ink-tertiary">{t("automations.cardSchedule.saving")}</p>}
      {!localError && !errorText && status === "saved" && <p className="mt-1.5 text-[12px] text-ink-tertiary">{t("automations.cardSchedule.saved")}</p>}
    </div>
  );
}
