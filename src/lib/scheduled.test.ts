import { describe, expect, it } from "vitest";

import {
  cancelScheduledMessage,
  earliestScheduleMs,
  listScheduledMessages,
  parseScheduleDateTimeLocal,
  scheduleDateTimeLocalValue,
  scheduleMessage,
} from "./scheduled";
import type { ScheduledMessage } from "../../shared/wire";

const record = (over: Partial<ScheduledMessage> = {}): ScheduledMessage => ({
  id: "r1", kind: "bot", botId: "b1", threadId: "t1", text: "hi",
  sendAt: 1_800_000_000_000, status: "pending", createdBy: "p", createdAt: 1, ...over,
});

describe("scheduled message api", () => {
  it("lists records from the scheduled-messages route", async () => {
    const calls: Array<[string, RequestInit | undefined]> = [];
    const rows = await listScheduledMessages(async (path, init) => {
      calls.push([path, init]);
      return { scheduledMessages: [record()] };
    });
    expect(calls).toEqual([["/api/scheduled-messages", undefined]]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id).toBe("r1");
  });

  it("posts a schedule and deletes by id", async () => {
    const calls: Array<[string, RequestInit | undefined]> = [];
    const request = async (path: string, init?: RequestInit) => {
      calls.push([path, init]);
      return path.endsWith("/r1") ? { scheduledMessage: record({ status: "canceled" }) } : { scheduledMessage: record() };
    };
    const created = await scheduleMessage({ kind: "bot", botId: "b1", threadId: "t1", text: "hi", sendAt: 5 }, request);
    expect(created.status).toBe("pending");
    expect(JSON.parse(String(calls[0]![1]!.body))).toMatchObject({ kind: "bot", botId: "b1", text: "hi", sendAt: 5 });
    const canceled = await cancelScheduledMessage("r1", request);
    expect(canceled.status).toBe("canceled");
    expect(calls[1]![0]).toBe("/api/scheduled-messages/r1");
    expect(calls[1]![1]!.method).toBe("DELETE");
  });
});

describe("datetime-local conversions", () => {
  it("round-trips a local date-time", () => {
    const ms = new Date(2026, 10, 5, 14, 30).getTime();
    const value = scheduleDateTimeLocalValue(ms);
    expect(value).toBe("2026-11-05T14:30");
    expect(parseScheduleDateTimeLocal(value)).toBe(ms);
  });

  it("refuses values that are not date-times", () => {
    expect(parseScheduleDateTimeLocal("")).toBeNull();
    expect(parseScheduleDateTimeLocal("not a date")).toBeNull();
    expect(parseScheduleDateTimeLocal("2026-13-40T99:99")).toBeNull();
  });

  it("keeps the earliest pick one minute out", () => {
    expect(earliestScheduleMs(1_000)).toBe(61_000);
  });
});
