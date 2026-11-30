import { describe, expect, it } from "vitest";

import ptBr from "../../../locales/pt-br.json";
import en from "../../../locales/en.json";
import type { AgendaEntry } from "@/components/whilo-routines/AgendaPlanner";

import {
  AGENDA_HORIZON_DAYS,
  DAY_CELL_LIMIT,
  DAY_MS,
  agendaRange,
  entryStatusCounts,
  groupEntriesByDay,
  groupEntriesByHour,
  isOutsideMonth,
  upcomingEntries,
} from "./agenda-model";

const NOW = Date.parse("2026-11-04T12:00:00Z"); // a Wednesday

function entry(at: string, status: AgendaEntry["status"] = "active", id = at): AgendaEntry {
  return {
    id,
    routineId: "routine-1",
    routineName: "Morning brief",
    botId: "bot-1",
    at,
    durationMinutes: 30,
    status,
    scheduleLabel: "Daily at 9:00",
  };
}

describe("agendaRange", () => {
  it("covers the Monday-to-Sunday week around the anchor", () => {
    const range = agendaRange("2026-11-04", "week", NOW);
    expect(range.days).toHaveLength(7);
    expect(range.days[0]).toBe("2026-11-02");
    expect(range.days[6]).toBe("2026-11-08");
    expect(range.from).toBe(Date.parse("2026-11-02T00:00:00Z"));
    expect(range.to).toBe(NOW + AGENDA_HORIZON_DAYS * DAY_MS);
  });

  it("extends the window to the horizon for the Next up rail", () => {
    const far = agendaRange("2030-01-15", "day", NOW);
    expect(far.days).toEqual(["2030-01-15"]);
    expect(far.to).toBe(Date.parse("2030-01-17T00:00:00Z"));
    const near = agendaRange("2026-11-04", "day", NOW);
    expect(near.to).toBe(NOW + AGENDA_HORIZON_DAYS * DAY_MS);
  });

  it("fills whole weeks for the month view", () => {
    const range = agendaRange("2026-11-04", "month", NOW);
    expect(range.days.length % 7).toBe(0);
    expect(range.days[0]).toBe("2026-10-26");
    expect(range.days.at(-1)).toBe("2026-12-06");
  });
});

describe("groupEntriesByDay", () => {
  it("buckets entries by their day in the agenda zone", () => {
    const byDay = groupEntriesByDay(
      [entry("2026-11-04T09:00:00Z"), entry("2026-11-04T18:30:00Z", "completed"), entry("2026-11-05T09:00:00Z")],
      "UTC",
    );
    expect(byDay.get("2026-11-04")).toHaveLength(2);
    expect(byDay.get("2026-11-05")).toHaveLength(1);
    expect(byDay.get("2026-11-06")).toBeUndefined();
  });
});

describe("groupEntriesByHour", () => {
  it("groups runs by wall-clock hour, earliest first", () => {
    const groups = groupEntriesByHour(
      [entry("2026-11-04T18:00:00Z"), entry("2026-11-04T09:15:00Z"), entry("2026-11-04T09:45:00Z")],
      "UTC",
    );
    expect(groups.map((group) => group.hour)).toEqual([9, 18]);
    expect(groups[0]!.entries).toHaveLength(2);
  });
});

describe("upcomingEntries", () => {
  it("keeps only active runs at or after now, capped", () => {
    const entries = [
      entry("2026-11-04T13:00:00Z"),
      entry("2026-11-04T14:00:00Z", "completed"),
      entry("2026-11-04T08:00:00Z"),
      entry("2026-11-04T15:00:00Z", "paused"),
      entry("2026-11-04T16:00:00Z"),
      entry("2026-11-04T17:00:00Z"),
      entry("2026-11-04T18:00:00Z"),
    ];
    const upcoming = upcomingEntries(entries, NOW, 2);
    expect(upcoming.map((item) => item.at)).toEqual(["2026-11-04T13:00:00Z", "2026-11-04T16:00:00Z"]);
  });
});

describe("isOutsideMonth", () => {
  it("marks grid days that belong to a neighbouring month", () => {
    expect(isOutsideMonth("2026-10-31", "2026-11-04")).toBe(true);
    expect(isOutsideMonth("2026-11-04", "2026-11-04")).toBe(false);
    expect(isOutsideMonth("2026-12-01", "2026-11-04")).toBe(true);
  });
});

describe("entryStatusCounts", () => {
  it("counts each status once per entry", () => {
    const counts = entryStatusCounts([entry("a", "active"), entry("b", "failed"), entry("c", "active"), entry("d", "paused")]);
    expect(counts).toEqual({ active: 2, paused: 1, completed: 0, failed: 1 });
  });
});

describe("dots.ag locale block", () => {
  const keys = Object.keys(en).filter((key) => key.startsWith("dots.ag."));

  it("exists in English", () => {
    expect(keys.length).toBeGreaterThan(30);
  });

  it("has a Portuguese counterpart for every key", () => {
    const missing = keys.filter((key) => !(key in ptBr));
    expect(missing).toEqual([]);
  });

  it("keeps the same placeholders in both languages", () => {
    for (const key of keys) {
      const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
      expect(placeholders(ptBr[key as keyof typeof ptBr] ?? ""), key).toEqual(placeholders(en[key as keyof typeof en]));
    }
  });
});

it("keeps the openbot day-cell caps", () => {
  expect(DAY_CELL_LIMIT).toEqual({ week: 4, month: 3 });
  expect(DAY_MS).toBe(86_400_000);
});
