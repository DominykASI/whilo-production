import { describe, expect, it } from "vitest";

import type { Bot, Message } from "@/state/store";
import { botCardStatus, botLastActivityAt, botMatchesFilter, botMatchesQuery } from "./bots-activity";

const bot = (extra: Partial<Bot> = {}): Bot => ({
  id: "b1",
  threadId: "t1",
  name: "Scout",
  title: "Research",
  description: "Checks every claim",
  notifications: true,
  color: "green",
  unread: false,
  modelSelection: { instanceId: "fake", model: "m" },
  messages: [],
  tasks: [{ threadId: "t1", title: "Main", createdAt: 10 }],
  ...extra,
});

const message = (at: number, text = "hi"): Message => ({ id: `m${at}`, role: "bot", kind: "text", text, at });

describe("botCardStatus", () => {
  it("reads idle when nothing is happening", () => {
    expect(botCardStatus(bot(), {})).toBe("idle");
  });

  it("reads waiting-on-you first, ahead of work", () => {
    expect(botCardStatus(bot({ activity: "waiting-on-you", busy: true }), {})).toBe("waiting");
  });

  it("reads working while a turn runs", () => {
    expect(botCardStatus(bot({ busy: true }), {})).toBe("working");
    expect(botCardStatus(bot({ tasks: [{ threadId: "t1", title: "Main", createdAt: 1, activity: "working" }] }), {})).toBe("working");
  });

  it("reads a teammate wait only when nothing else is louder", () => {
    expect(botCardStatus(bot({ waitingForTeammates: true }), {})).toBe("teammate");
    expect(botCardStatus(bot({ waitingForTeammates: true, busy: true }), {})).toBe("working");
  });

  it("reads a queued turn from the pending queue", () => {
    const candidate = bot({ tasks: [{ threadId: "t1", title: "Main", createdAt: 1 }] });
    expect(botCardStatus(candidate, { t1: [{ queueId: "q", text: "later" }] })).toBe("queued");
  });

  it("reads unread after work and queue", () => {
    expect(botCardStatus(bot({ unread: true, tasks: [] }), {})).toBe("unread");
    const unreadTask = bot({ tasks: [{ threadId: "t1", title: "Main", createdAt: 1, unread: true }] });
    expect(botCardStatus(unreadTask, {})).toBe("unread");
    expect(botCardStatus(unreadTask, { t1: [{ queueId: "q", text: "later" }] })).toBe("queued");
  });
});

describe("botLastActivityAt", () => {
  it("takes the newest thread stamp or message, whichever is later", () => {
    const candidate = bot({
      tasks: [
        { threadId: "t1", title: "Main", createdAt: 10, updatedAt: 50 },
        { threadId: "t2", title: "Side", createdAt: 90 },
      ],
      messages: [message(30), message(200)],
    });
    expect(botLastActivityAt(candidate)).toBe(200);
    expect(botLastActivityAt(bot({ tasks: [{ threadId: "t1", title: "Main", createdAt: 10, updatedAt: 50 }] }))).toBe(50);
    expect(botLastActivityAt(bot({ tasks: [] }))).toBe(0);
  });
});

describe("botMatchesFilter", () => {
  it("keeps every bot on All and splits the rest by status", () => {
    const idle = bot({ id: "idle" });
    const busy = bot({ id: "busy", busy: true });
    const waiting = bot({ id: "waiting", activity: "waiting-on-you" });
    const unread = bot({ id: "unread", unread: true, tasks: [] });
    const bots = [idle, busy, waiting, unread];
    const queued = {};
    expect(bots.filter((candidate) => botMatchesFilter(candidate, queued, "all"))).toHaveLength(4);
    expect(bots.filter((candidate) => botMatchesFilter(candidate, queued, "needsYou")).map((candidate) => candidate.id)).toEqual(["waiting"]);
    expect(bots.filter((candidate) => botMatchesFilter(candidate, queued, "working")).map((candidate) => candidate.id)).toEqual(["busy"]);
    expect(bots.filter((candidate) => botMatchesFilter(candidate, queued, "unread")).map((candidate) => candidate.id)).toEqual(["unread"]);
  });
});

describe("botMatchesQuery", () => {
  it("matches name, title and description, case-insensitively", () => {
    const candidate = bot();
    expect(botMatchesQuery(candidate, "scout")).toBe(true);
    expect(botMatchesQuery(candidate, "RESEARCH")).toBe(true);
    expect(botMatchesQuery(candidate, "claim")).toBe(true);
    expect(botMatchesQuery(candidate, "  ")).toBe(true);
    expect(botMatchesQuery(candidate, "forge")).toBe(false);
  });
});
