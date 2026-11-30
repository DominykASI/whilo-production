import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CirclePause,
  Clock3,
  Globe2,
  Monitor,
  Plus,
  X,
} from "lucide-react";
import { useCallback, useMemo, useState, type ReactNode } from "react";

import { EmptyState } from "@/components/empty-state/EmptyState";
import { buildAgendaEntries, type AgendaEntry, type AgendaStatus } from "@/components/whilo-routines/AgendaPlanner";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { useRuntimeCapabilities } from "@/lib/runtime-capability";
import {
  addDaysKey,
  addMonthsKey,
  calendarDaysFor,
  clockText,
  dateOfKey,
  dayKey,
  dayText,
  hourOf,
  monthStartKey,
  useTimezone,
  useZoneMovePrompt,
  zoneLabel,
  type CalendarView,
  type UseTimezone,
} from "@/lib/use-timezone";
import { useStore } from "@/state/store";
import type { LocaleKey } from "@/locales";

import {
  DAY_CELL_LIMIT,
  agendaRange,
  entryStatusCounts,
  groupEntriesByDay,
  groupEntriesByHour,
  isOutsideMonth,
  upcomingEntries,
} from "./agenda-model";
import "./agenda.css";

const STATUS_TEXT = {
  active: "dots.ag.statusActive",
  paused: "dots.ag.statusPaused",
  completed: "dots.ag.statusCompleted",
  failed: "dots.ag.statusFailed",
} as const satisfies Record<AgendaStatus, LocaleKey>;

const VIEW_TEXT = {
  day: "dots.ag.viewDay",
  week: "dots.ag.viewWeek",
  month: "dots.ag.viewMonth",
} as const satisfies Record<CalendarView, LocaleKey>;

const PREVIOUS_TEXT = {
  day: "dots.ag.previousDay",
  week: "dots.ag.previousWeek",
  month: "dots.ag.previousMonth",
} as const satisfies Record<CalendarView, LocaleKey>;

const NEXT_TEXT = {
  day: "dots.ag.nextDay",
  week: "dots.ag.nextWeek",
  month: "dots.ag.nextMonth",
} as const satisfies Record<CalendarView, LocaleKey>;

function StatusMark({ status }: { status: AgendaStatus }) {
  if (status === "paused") return <CirclePause size={12} className="shrink-0 text-ink-tertiary" aria-hidden />;
  if (status === "failed") return <X size={12} className="shrink-0 text-danger" aria-hidden />;
  if (status === "completed") return <Check size={12} className="shrink-0 text-success" aria-hidden />;
  return <span aria-hidden className="size-2 shrink-0 rounded-full bg-accent" />;
}

function statusLabel(status: AgendaStatus): string {
  return t(STATUS_TEXT[status]);
}

function RunChip({ entry, timezone, onOpenRoutine }: { entry: AgendaEntry; timezone: UseTimezone; onOpenRoutine: (routineId: string) => void }) {
  const at = Date.parse(entry.at);
  return (
    <button
      type="button"
      onClick={() => onOpenRoutine(entry.routineId)}
      aria-label={t("dots.ag.runLabel", { name: entry.routineName, time: clockText(at, timezone.timeZone), status: statusLabel(entry.status) })}
      className="flex w-full items-center gap-1.5 rounded-md border border-hairline/40 bg-inset px-1.5 py-1 text-left hover:bg-raised"
    >
      <StatusMark status={entry.status} />
      <span className="shrink-0 text-[10px] tabular-nums text-ink-secondary">{clockText(at, timezone.timeZone)}</span>
      <span className="min-w-0 flex-1 truncate text-[11px] text-ink">{entry.routineName}</span>
    </button>
  );
}

function AgendaRow({ entry, timezone, when, onOpenRoutine }: { entry: AgendaEntry; timezone: UseTimezone; when?: string; onOpenRoutine: (routineId: string) => void }) {
  const at = Date.parse(entry.at);
  return (
    <button
      type="button"
      onClick={() => onOpenRoutine(entry.routineId)}
      className="flex w-full items-center gap-2.5 rounded-lg border border-hairline/40 bg-card px-3 py-2 text-left hover:bg-raised"
    >
      <StatusMark status={entry.status} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium text-ink">{entry.routineName}</span>
        <span className="mt-0.5 block truncate text-[11.5px] text-ink-secondary">
          {when ?? clockText(at, timezone.timeZone)} · {entry.scheduleLabel} · {statusLabel(entry.status)}
        </span>
      </span>
      <span className="shrink-0 text-[11px] tabular-nums text-ink-tertiary">{clockText(at, timezone.timeZone)}</span>
    </button>
  );
}

interface DayCellProps {
  day: string;
  entries: readonly AgendaEntry[];
  view: Exclude<CalendarView, "day">;
  timezone: UseTimezone;
  todayKey: string;
  anchorKey: string;
  onOpenDay: (day: string) => void;
  onOpenRoutine: (routineId: string) => void;
}

function DayCell({ day, entries, view, timezone, todayKey, anchorKey, onOpenDay, onOpenRoutine }: DayCellProps) {
  const limit = DAY_CELL_LIMIT[view === "month" ? "month" : "week"];
  const hidden = Math.max(0, entries.length - limit);
  const outside = view === "month" && isOutsideMonth(day, anchorKey);
  const past = day < todayKey;
  const noon = dateOfKey(day).getTime();
  return (
    <li
      className={cn(
        "flex min-h-28 flex-col gap-1 rounded-lg border border-hairline/50 bg-card/70 p-1.5",
        past && "opacity-60",
        outside && "border-hairline/30 opacity-50",
        day === todayKey && "border-accent/70 bg-accent/[0.05]",
      )}
      data-today={day === todayKey ? "" : undefined}
      data-past={past ? "" : undefined}
      data-outside={outside ? "" : undefined}
      aria-current={day === todayKey ? "date" : undefined}
    >
      <h3>
        <button
          type="button"
          onClick={() => onOpenDay(day)}
          aria-label={t("dots.ag.openDay", { day: dayText(noon, "UTC", { weekday: "long", month: "long", day: "numeric" }) })}
          className={cn(
            "flex w-full items-baseline gap-1.5 rounded-md px-1 py-0.5 text-left text-[11px] hover:bg-raised",
            day === todayKey ? "font-semibold text-accent-text" : "text-ink-secondary",
          )}
        >
          <span className="uppercase tracking-wide">{dayText(noon, "UTC", { weekday: "short" })}</span>
          <strong className="text-[12px] text-ink">{dateOfKey(day).getUTCDate()}</strong>
        </button>
      </h3>
      {entries.length > 0 && (
        <ul className="flex list-none flex-col gap-1 p-0">
          {entries.slice(0, limit).map((entry) => (
            <li key={entry.id}>
              <RunChip entry={entry} timezone={timezone} onOpenRoutine={onOpenRoutine} />
            </li>
          ))}
        </ul>
      )}
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => onOpenDay(day)}
          aria-label={t("dots.ag.showDay", { count: entries.length, day: dayText(noon, "UTC", { weekday: "long", month: "long", day: "numeric" }) })}
          className="mt-auto w-full rounded-md px-1 py-0.5 text-left text-[10.5px] text-ink-secondary hover:bg-raised"
        >
          {t("dots.ag.more", { count: hidden })}
        </button>
      )}
    </li>
  );
}

function Card({ title, children, className }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl border border-hairline/50 bg-card p-3", className)}>
      {title && <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-tertiary">{title}</h3>}
      {children}
    </section>
  );
}

function MiniCalendar({ anchor, timezone, todayKey, selectedKey, onOpenDay, onShiftMonth }: {
  anchor: number;
  timezone: UseTimezone;
  todayKey: string;
  selectedKey: string;
  onOpenDay: (day: string) => void;
  onShiftMonth: (direction: -1 | 1) => void;
}) {
  const anchorKey = dayKey(anchor, timezone.timeZone);
  const days = calendarDaysFor(anchorKey, "month");
  const monthLabel = dayText(dateOfKey(days[0] ?? anchorKey).getTime(), "UTC", { month: "long", year: "numeric" });
  return (
    <Card title={t("dots.ag.miniCalendar")}>
      <div className="mb-1 flex items-center justify-between">
        <p className="text-[12.5px] font-medium text-ink">{monthLabel}</p>
        <div className="flex items-center">
          <button type="button" onClick={() => onShiftMonth(-1)} aria-label={t("dots.ag.previousMonth")} className="rounded-md p-1 text-ink-secondary hover:bg-raised hover:text-ink">
            <ChevronLeft size={14} aria-hidden />
          </button>
          <button type="button" onClick={() => onShiftMonth(1)} aria-label={t("dots.ag.nextMonth")} className="rounded-md p-1 text-ink-secondary hover:bg-raised hover:text-ink">
            <ChevronRight size={14} aria-hidden />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center" aria-hidden>
        {days.slice(0, 7).map((key) => (
          <span key={key} className="py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-ink-tertiary">
            {dayText(dateOfKey(key).getTime(), "UTC", { weekday: "narrow" })}
          </span>
        ))}
      </div>
      <ol className="grid list-none grid-cols-7 gap-0.5 p-0">
        {days.map((key) => {
          const outside = isOutsideMonth(key, anchorKey);
          const today = key === todayKey;
          const selected = key === selectedKey;
          return (
            <li key={key}>
              <button
                type="button"
                onClick={() => onOpenDay(key)}
                aria-label={t("dots.ag.openDay", { day: dayText(dateOfKey(key).getTime(), "UTC", { weekday: "long", month: "long", day: "numeric" }) })}
                aria-current={today ? "date" : undefined}
                className={cn(
                  "flex h-7 w-full items-center justify-center rounded-md text-[11px] tabular-nums",
                  outside ? "text-ink-tertiary/60 hover:bg-raised" : "text-ink-secondary hover:bg-raised hover:text-ink",
                  today && "bg-accent/15 font-semibold text-accent-text",
                  selected && !today && "ring-1 ring-accent/60 text-ink",
                )}
              >
                {dateOfKey(key).getUTCDate()}
              </button>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

export function DotsAgendaPage() {
  const { state, dispatch } = useStore();
  const capabilities = useRuntimeCapabilities();
  const desktop = capabilities.isDesktop;
  const timezone = useTimezone();
  const [view, setView] = useState<CalendarView>("week");
  const [anchor, setAnchor] = useState(() => Date.now());
  const [miniAnchor, setMiniAnchor] = useState(() => Date.now());
  const [movedCount, setMovedCount] = useState<number | null>(null);

  const routinesInZone = useCallback(
    (zone: string) => {
      const zoneName = zone.replaceAll("_", " ");
      return state.routines.filter((routine) => zoneName.length > 0 && (routine.warning ?? "").includes(zoneName)).length;
    },
    [state.routines],
  );
  const prompt = useZoneMovePrompt("this-computer", routinesInZone);

  const anchorKey = dayKey(anchor, timezone.timeZone);
  const todayKey = dayKey(timezone.now, timezone.timeZone);
  const range = useMemo(() => agendaRange(anchorKey, view, timezone.now), [anchorKey, view, timezone.now]);

  const entries = useMemo(
    () => buildAgendaEntries({ routines: state.routines, runs: state.routineRuns, now: timezone.now }, range.from, range.to),
    [range.from, range.to, state.routineRuns, state.routines, timezone.now],
  );

  const byDay = useMemo(() => groupEntriesByDay(entries, timezone.timeZone), [entries, timezone.timeZone]);
  const dayEntries = view === "day" ? (byDay.get(anchorKey) ?? []) : [];
  const hourGroups = useMemo(() => groupEntriesByHour(dayEntries, timezone.timeZone), [dayEntries, timezone.timeZone]);
  const upcoming = useMemo(() => upcomingEntries(entries, timezone.now), [entries, timezone.now]);
  const counts = useMemo(() => entryStatusCounts(entries), [entries]);

  const move = useCallback(
    (direction: -1 | 1) => {
      setAnchor((current) => {
        const date = new Date(current);
        if (view === "month") date.setMonth(date.getMonth() + direction);
        else if (view === "week") date.setDate(date.getDate() + direction * 7);
        else date.setDate(date.getDate() + direction);
        return date.getTime();
      });
    },
    [view],
  );

  const openDay = useCallback((day: string) => {
    const at = dateOfKey(day).getTime() + 12 * 3_600_000;
    setAnchor(at);
    setMiniAnchor(at);
    setView("day");
  }, []);

  const shiftMiniMonth = useCallback(
    (direction: -1 | 1) => {
      setMiniAnchor((current) => {
        const key = dayKey(current, timezone.timeZone);
        return dateOfKey(addMonthsKey(monthStartKey(key), direction)).getTime();
      });
    },
    [timezone.timeZone],
  );

  const openRoutine = useCallback(
    (routineId: string) => {
      const routine = state.routines.find((candidate) => candidate.id === routineId);
      if (!routine) return;
      dispatch({ type: "showRoutines", section: "schedule", botId: routine.botId, routineId: routine.id });
    },
    [dispatch, state.routines],
  );

  const rangeLabel = useMemo(() => {
    const days = range.days;
    const first = days[0] ?? anchorKey;
    const last = days[days.length - 1] ?? anchorKey;
    if (view === "day") return dayText(dateOfKey(first).getTime(), "UTC", { weekday: "long", month: "long", day: "numeric" });
    if (view === "month") return dayText(dateOfKey(first).getTime(), "UTC", { month: "long", year: "numeric" });
    return t("dots.ag.range", {
      start: dayText(dateOfKey(first).getTime(), "UTC", { month: "short", day: "numeric" }),
      end: dayText(dateOfKey(last).getTime(), "UTC", { month: "short", day: "numeric", year: "numeric" }),
    });
  }, [anchorKey, range.days, view]);

  const upcomingWhen = useCallback(
    (at: string) => {
      const key = dayKey(Date.parse(at), timezone.timeZone);
      const time = clockText(Date.parse(at), timezone.timeZone);
      if (key === todayKey) return t("dots.ag.todayAt", { time });
      if (key === addDaysKey(todayKey, 1)) return t("dots.ag.tomorrowAt", { time });
      return t("dots.ag.atDay", { day: dayText(Date.parse(at), timezone.timeZone, { weekday: "short", month: "short", day: "numeric" }), time });
    },
    [timezone, todayKey],
  );

  const hasRoutines = state.routines.length > 0;
  const loading = state.routinesLoadState === "loading" && !hasRoutines;
  const loadFailed = state.routinesLoadState === "error" && !hasRoutines;
  const weekStripDays = calendarDaysFor(dayKey(timezone.now, timezone.timeZone), "week");
  const nowHour = hourOf(timezone.now, timezone.timeZone);

  return (
    <main className="dots-agenda flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-app text-ink animate-workspace-in">
      <header className="flex shrink-0 flex-wrap items-center gap-3 border-b border-hairline/40 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-accent-text">
            <CalendarDays size={16} aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-[16px] font-semibold leading-5">{t("dots.ag.title")}</h1>
            <p className="hidden items-center gap-1.5 truncate text-[11.5px] text-ink-secondary sm:flex">
              <Globe2 size={11} aria-hidden />
              {t("dots.ag.subtitle", { zone: timezone.label })}
            </p>
          </div>
        </div>
        {!desktop && (
          <span className="flex items-center gap-1.5 rounded-full border border-hairline/50 bg-inset px-2.5 py-1 text-[11px] text-ink-secondary">
            <Monitor size={12} aria-hidden />
            {t("dots.ag.desktopOnly")}
          </span>
        )}
        <div className="ml-auto flex w-full min-w-0 flex-wrap items-center gap-2 lg:w-auto">
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => move(-1)} aria-label={t(PREVIOUS_TEXT[view])} className="rounded-md p-1.5 text-ink-secondary hover:bg-raised hover:text-ink">
              <ChevronLeft size={16} aria-hidden />
            </button>
            <button type="button" onClick={() => move(1)} aria-label={t(NEXT_TEXT[view])} className="rounded-md p-1.5 text-ink-secondary hover:bg-raised hover:text-ink">
              <ChevronRight size={16} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => {
                const at = Date.now();
                setAnchor(at);
                setMiniAnchor(at);
              }}
              className="flex items-center gap-1.5 rounded-lg border border-hairline/50 px-2.5 py-1.5 text-[12px] font-medium text-ink hover:bg-raised"
            >
              <Clock3 size={13} aria-hidden />
              {t("dots.ag.today")}
            </button>
            <p className="min-w-0 truncate px-1 text-[13.5px] font-medium text-ink" aria-live="polite">
              {rangeLabel}
            </p>
          </div>
          <div role="group" aria-label={t("dots.ag.view")} className="flex items-center rounded-lg border border-hairline/50 bg-inset p-0.5">
            {(["day", "week", "month"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={view === option}
                onClick={() => setView(option)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-[12px] font-medium",
                  view === option ? "bg-raised text-ink shadow-sm" : "text-ink-secondary hover:text-ink",
                )}
              >
                {t(VIEW_TEXT[option])}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => dispatch({ type: "showRoutines", section: "logs" })}
            className="rounded-lg border border-hairline/50 px-2.5 py-1.5 text-[12px] font-medium text-ink hover:bg-raised"
          >
            {t("dots.ag.logs")}
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid w-full max-w-[1240px] gap-4 px-4 py-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_16.5rem]">
          <div className="min-w-0">
            {/* Mobile week strip: quick jump to any day of the current week. */}
            <ol aria-label={t("dots.ag.weekStrip")} className="ag-strip -mx-4 mb-3 flex list-none gap-1 overflow-x-auto px-4 pb-1 sm:hidden">
              {weekStripDays.map((key) => {
                const selected = key === anchorKey && view === "day";
                const today = key === todayKey;
                return (
                  <li key={key} className="shrink-0">
                    <button
                      type="button"
                      onClick={() => openDay(key)}
                      aria-current={today ? "date" : undefined}
                      className={cn(
                        "flex w-12 flex-col items-center rounded-lg border px-1 py-1.5",
                        selected ? "border-accent/70 bg-accent/10" : "border-hairline/40 bg-card",
                        today && !selected && "border-accent/40",
                      )}
                    >
                      <span className={cn("text-[9.5px] font-semibold uppercase tracking-wide", today ? "text-accent-text" : "text-ink-tertiary")}>
                        {dayText(dateOfKey(key).getTime(), "UTC", { weekday: "short" })}
                      </span>
                      <strong className={cn("text-[13px] tabular-nums", today ? "text-accent-text" : "text-ink")}>{dateOfKey(key).getUTCDate()}</strong>
                    </button>
                  </li>
                );
              })}
            </ol>

            {movedCount !== null && (
              <p role="status" className="mb-3 rounded-xl border border-accent/40 bg-accent/10 px-3 py-2 text-[12px] text-ink-secondary">
                {t("dots.ag.zoneMoved", { count: movedCount, zone: timezone.label })}
              </p>
            )}
            {prompt.request && (
              <div role="alertdialog" aria-label={t("dots.ag.zoneTitle", { zone: timezone.label })} className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-accent/40 bg-accent/10 px-3.5 py-3">
                <Globe2 size={16} className="shrink-0 text-accent-text" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-ink">{t("dots.ag.zoneTitle", { zone: timezone.label })}</p>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-secondary">
                    {t("dots.ag.zoneBody", {
                      count: prompt.request.count,
                      scope: t(desktop ? "dots.ag.scopeComputer" : "dots.ag.scopeServer"),
                      from: zoneLabel(prompt.request.from),
                      zone: timezone.label,
                    })}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={prompt.dismiss} className="rounded-lg border border-hairline/50 bg-control px-3 py-1.5 text-[12px] font-medium text-ink hover:bg-raised-hover">
                    {t("dots.ag.zoneKeep")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMovedCount(prompt.request?.count ?? 0);
                      prompt.accept();
                    }}
                    className="rounded-lg bg-accent px-3 py-1.5 text-[12px] font-semibold text-accent-ink hover:brightness-110"
                  >
                    {t("dots.ag.zoneMove")}
                  </button>
                </div>
              </div>
            )}

            {loading ? (
              <div role="status" className="grid gap-2" aria-busy="true">
                <p className="sr-only">{t("dots.ag.loading")}</p>
                {Array.from({ length: 6 }, (_, index) => (
                  <div key={index} className="h-16 animate-pulse rounded-lg bg-inset" />
                ))}
              </div>
            ) : loadFailed ? (
              <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2.5 text-[12.5px] text-danger">
                {t("dots.ag.loadFailed")}
              </p>
            ) : !hasRoutines ? (
              <EmptyState
                className="rounded-2xl border border-dashed border-hairline/50"
                icon={CalendarDays}
                title={t("dots.ag.emptyTitle")}
                body={t("dots.ag.emptyBody")}
                primaryAction={{
                  label: t("dots.ag.newRoutine"),
                  icon: Plus,
                  onClick: () => dispatch({ type: "showRoutines", section: "schedule", view: "list" }),
                }}
              />
            ) : view === "day" ? (
              <div className="grid gap-4" data-agenda-view="day">
                {hourGroups.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-hairline/50 p-6 text-center text-[12.5px] text-ink-secondary">{t("dots.ag.dayEmpty")}</p>
                ) : (
                  hourGroups.map((group) => {
                    const isNow = anchorKey === todayKey && group.hour === nowHour;
                    return (
                      <section key={group.hour} className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-3 border-t border-hairline/40 pt-3 first:border-t-0 first:pt-0 sm:grid-cols-[4rem_minmax(0,1fr)]">
                        <h3 className="flex flex-col items-start gap-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-ink-tertiary tabular-nums">
                          {clockText(Date.parse(group.entries[0]!.at), timezone.timeZone, true)}
                          {isNow && (
                            <span className="rounded-full bg-accent/15 px-1.5 py-px text-[9.5px] font-semibold normal-case tracking-normal text-accent-text">
                              {t("dots.ag.now")}
                            </span>
                          )}
                        </h3>
                        <ul className="grid list-none gap-1.5 p-0">
                          {group.entries.map((entry) => (
                            <li key={entry.id}>
                              <AgendaRow entry={entry} timezone={timezone} onOpenRoutine={openRoutine} />
                            </li>
                          ))}
                        </ul>
                      </section>
                    );
                  })
                )}
              </div>
            ) : (
              <div className="grid gap-4" data-agenda-view={view}>
                <div className="hidden grid-cols-7 gap-1 text-center sm:grid" aria-hidden>
                  {range.days.slice(0, 7).map((key) => (
                    <span key={key} className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-tertiary">
                      {dayText(dateOfKey(key).getTime(), "UTC", { weekday: "short" })}
                    </span>
                  ))}
                </div>
                <ol className={cn("grid list-none gap-1.5 p-0", view === "week" ? "grid-cols-1 sm:grid-cols-7" : "grid-cols-2 sm:grid-cols-7")}>
                  {range.days.map((key) => (
                    <DayCell
                      key={key}
                      day={key}
                      entries={byDay.get(key) ?? []}
                      view={view}
                      timezone={timezone}
                      todayKey={todayKey}
                      anchorKey={anchorKey}
                      onOpenDay={openDay}
                      onOpenRoutine={openRoutine}
                    />
                  ))}
                </ol>
              </div>
            )}
          </div>

          <aside className="grid content-start gap-4">
            <MiniCalendar
              anchor={miniAnchor}
              timezone={timezone}
              todayKey={todayKey}
              selectedKey={anchorKey}
              onOpenDay={openDay}
              onShiftMonth={shiftMiniMonth}
            />
            <Card title={t("dots.ag.upcoming")}>
              {upcoming.length === 0 ? (
                <p className="text-[12.5px] text-ink-secondary">{t("dots.ag.upcomingEmpty")}</p>
              ) : (
                <ul className="grid list-none gap-1.5 p-0">
                  {upcoming.map((entry) => (
                    <li key={entry.id}>
                      <AgendaRow entry={entry} timezone={timezone} when={upcomingWhen(entry.at)} onOpenRoutine={openRoutine} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card title={t("dots.ag.legend")} className="px-3 py-2.5">
              <ul className="flex list-none flex-wrap items-center gap-x-3 gap-y-1.5 p-0 text-[11px] text-ink-secondary">
                {(
                  [
                    ["active", "bg-accent", "dots.ag.statusActive"],
                    ["completed", "bg-success", "dots.ag.statusCompleted"],
                    ["failed", "bg-danger", "dots.ag.statusFailed"],
                    ["paused", "bg-ink-tertiary", "dots.ag.statusPaused"],
                  ] as const
                ).map(([status, tone, key]) => (
                  <li key={status} className="flex items-center gap-1.5">
                    <span aria-hidden className={cn("size-2 rounded-full", tone)} />
                    {t(key)}
                    <span className="tabular-nums text-ink-tertiary">{counts[status]}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </aside>
        </div>
      </div>
    </main>
  );
}

export const AgendaPage = DotsAgendaPage;
