import { describe, expect, it } from "vitest";

import { chatScheduleDraftFor, chatScheduleFor, type ChatScheduleDraft } from "./chat-schedule";
import type { RoutineSchedule } from "./routines";

const NOW = new Date(2026, 9, 17, 12, 0).getTime(); // Saturday Oct 17 2026, noon local

const draftFor = (schedule: RoutineSchedule, botEngine = "claude") =>
  chatScheduleDraftFor(schedule, NOW, botEngine);

const build = (draft: ChatScheduleDraft, current?: RoutineSchedule, botEngine = "claude") =>
  chatScheduleFor(draft, { now: NOW, current, botEngine });

describe("chatScheduleDraftFor", () => {
  it("reads a daily schedule as every day at its time", () => {
    const draft = draftFor({ type: "daily", time: "09:30", weekdays: [0, 1, 2, 3, 4, 5, 6] });
    expect(draft.choice).toBe("daily");
    expect(draft.time).toBe("09:30");
  });

  it("reads weekday, weekly and custom daily schedules apart", () => {
    expect(draftFor({ type: "daily", time: "09:00", weekdays: [1, 2, 3, 4, 5] }).choice).toBe("weekdays");
    const weekly = draftFor({ type: "daily", time: "17:00", weekdays: [3] });
    expect(weekly.choice).toBe("weekly");
    expect(weekly.weekdays).toEqual([3]);
    expect(draftFor({ type: "daily", time: "08:00", weekdays: [1, 6] }).choice).toBe("custom");
  });

  it("reads a once schedule's instant and keeps its wall time for the daily fields", () => {
    const at = new Date(2026, 9, 20, 8, 30).getTime();
    const draft = draftFor({ type: "once", at });
    expect(draft.choice).toBe("once");
    expect(draft.at).toBe(at);
    expect(draft.time).toBe("08:30");
  });

  it("reads an interval schedule's minutes, days, window and end", () => {
    const draft = draftFor({
      type: "interval", everyMinutes: 30, anchorAt: NOW - 60_000,
      weekdays: [1, 2, 3, 4, 5], window: { start: "09:00", end: "17:00" }, endsAt: NOW + 86_400_000,
    });
    expect(draft.choice).toBe("interval");
    expect(draft.everyMinutes).toBe(30);
    expect(draft.intervalDays).toBe("weekdays");
    expect(draft.intervalWindow).toBe("custom");
    expect(draft.intervalWindowStart).toBe("09:00");
    expect(draft.intervalEnd).toBe("on-date");
  });

  it("reads a limit-reset schedule's engine and repeat", () => {
    const draft = draftFor({ type: "limit_reset", engine: "codex", repeat: "every_reset", at: null });
    expect(draft.choice).toBe("limit_reset");
    expect(draft.limitResetEngine).toBe("codex");
    expect(draft.limitResetRepeat).toBe("every_reset");
  });
});

describe("chatScheduleFor", () => {
  it("round-trips each daily flavour to the same schedule", () => {
    for (const schedule of [
      { type: "daily", time: "09:00", weekdays: [0, 1, 2, 3, 4, 5, 6] },
      { type: "daily", time: "09:00", weekdays: [1, 2, 3, 4, 5] },
      { type: "daily", time: "17:30", weekdays: [3] },
      { type: "daily", time: "08:15", weekdays: [1, 6] },
    ] as RoutineSchedule[]) {
      const built = build(draftFor(schedule));
      expect(built).toEqual({ ok: true, schedule });
    }
  });

  it("builds a once schedule from the picked instant", () => {
    const at = new Date(2026, 9, 20, 8, 30).getTime();
    expect(build(draftFor({ type: "once", at }))).toEqual({ ok: true, schedule: { type: "once", at } });
  });

  it("rejects a malformed time", () => {
    const draft = { ...draftFor({ type: "daily", time: "09:00", weekdays: [1, 2, 3, 4, 5] }), time: "9am" };
    const built = build(draft);
    expect(built.ok).toBe(false);
  });

  it("keeps an unchanged interval's anchor and sends explicit defaults for the rest", () => {
    const current: RoutineSchedule = { type: "interval", everyMinutes: 30, anchorAt: NOW - 3_600_000 };
    const built = build(draftFor(current), current);
    expect(built).toEqual({
      ok: true,
      schedule: { type: "interval", everyMinutes: 30, anchorAt: current.anchorAt, weekdays: null, window: null, endsAt: null },
    });
  });

  it("rejects interval minutes outside 5–1440 and a window shorter than the interval", () => {
    const base = draftFor({ type: "interval", everyMinutes: 15, anchorAt: NOW });
    expect(build({ ...base, everyMinutes: 3 }).ok).toBe(false);
    expect(build({ ...base, everyMinutes: 2_000 }).ok).toBe(false);
    const windowed = {
      ...base, intervalWindow: "custom" as const, intervalWindowStart: "09:00", intervalWindowEnd: "09:10",
    };
    const built = build(windowed);
    expect(built.ok).toBe(false);
    if (!built.ok) expect(built.error).toContain("at least 15 minutes");
  });

  it("rejects an interval end before its first run", () => {
    const base = draftFor({ type: "interval", everyMinutes: 15, anchorAt: NOW });
    const built = build({ ...base, intervalEnd: "on-date", intervalEndDate: "2020-01-01" });
    expect(built.ok).toBe(false);
  });

  it("builds a monthly cron schedule from the draft", () => {
    const draft = draftFor({ type: "cron", expression: "0 9 15 * *", timeZone: "America/New_York" });
    expect(draft.choice).toBe("monthly");
    const built = build(draft);
    expect(built.ok).toBe(true);
    if (built.ok) expect(built.schedule).toMatchObject({ type: "cron", timeZone: "America/New_York" });
  });

  it("keeps a custom cron expression verbatim", () => {
    const draft = draftFor({ type: "cron", expression: "*/20 9-17 * * 1-5", timeZone: "UTC" });
    expect(draft.choice).toBe("cron");
    const built = build(draft);
    expect(built.ok).toBe(true);
    if (built.ok) expect(built.schedule).toMatchObject({ type: "cron", expression: "*/20 9-17 * * 1-5", timeZone: "UTC" });
  });

  it("rejects an invalid cron expression", () => {
    const draft = draftFor({ type: "cron", expression: "0 9 * * 1-5", timeZone: "UTC" });
    expect(draft.choice).toBe("cron");
    const broken = { ...draft, cronDraft: { ...draft.cronDraft, expression: "not a cron" } };
    expect(build(broken).ok).toBe(false);
  });

  it("builds a limit-reset schedule, defaulting the engine to the bot's", () => {
    const draft = { ...draftFor({ type: "limit_reset", engine: "", repeat: "once", at: null }), limitResetEngine: "" };
    const built = build(draft, undefined, "claude");
    expect(built).toEqual({ ok: true, schedule: { type: "limit_reset", engine: "claude", repeat: "once" } });
  });
});
