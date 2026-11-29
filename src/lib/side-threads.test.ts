import { describe, expect, it } from "vitest";

import type { Bot, Message, Task } from "@/state/store";
import {
  canBranchIntoSideThread,
  mainSideThreadId,
  sideThreadSeed,
  sideThreadState,
  sideThreadsOf,
  sortSideThreads,
  viewingSideThread,
} from "@/lib/side-threads";

const task = (threadId: string, extra: Partial<Task> = {}): Task => ({
  threadId,
  title: threadId,
  createdAt: 1_000,
  ...extra,
});

const bot = (extra: Partial<Bot> = {}): Bot =>
  ({
    id: "bot-1",
    threadId: "main",
    name: "Agent",
    tasks: [task("main", { createdAt: 1 }), task("side-1", { createdAt: 2 }), task("run-1", { createdAt: 3, routineRunId: "run" })],
    ...extra,
  }) as Bot;

const message = (extra: Partial<Message> = {}): Message =>
  ({ id: "m-1", role: "user", kind: "text", text: "hello there", at: 1_000, ...extra }) as Message;

describe("mainSideThreadId", () => {
  it("prefers the wire's mainThreadId", () => {
    expect(mainSideThreadId(bot({ mainThreadId: "side-1", threadId: "main" }))).toBe("side-1");
  });

  it("falls back to the oldest open non-routine task", () => {
    expect(mainSideThreadId(bot({ threadId: "side-1" }))).toBe("main");
  });

  it("falls back to the selected thread when there are no tasks", () => {
    expect(mainSideThreadId(bot({ threadId: "x", tasks: [] }))).toBe("x");
  });
});

describe("sideThreadsOf", () => {
  it("lists every task but the main one and routine runs", () => {
    expect(sideThreadsOf(bot()).map((entry) => entry.threadId)).toEqual(["side-1"]);
  });

  it("returns nothing for a bot with only its main thread", () => {
    expect(sideThreadsOf(bot({ tasks: [task("main")] }))).toEqual([]);
  });
});

describe("viewingSideThread", () => {
  it("is true only while a side thread is selected", () => {
    expect(viewingSideThread(bot({ threadId: "side-1" }))).toBe(true);
    expect(viewingSideThread(bot({ threadId: "main" }))).toBe(false);
    expect(viewingSideThread(bot({ threadId: "run-1" }))).toBe(false);
    expect(viewingSideThread(undefined)).toBe(false);
  });
});

describe("sideThreadState", () => {
  it("ranks waiting above working above unread above idle", () => {
    expect(sideThreadState(task("t", { activity: "waiting-on-you", unread: true }))).toBe("waiting");
    expect(sideThreadState(task("t", { busy: true, unread: true }))).toBe("working");
    expect(sideThreadState(task("t", { waitingForTeammates: true }))).toBe("working");
    expect(sideThreadState(task("t", { unread: true }))).toBe("unread");
    expect(sideThreadState(task("t", { queued: true }))).toBe("unread");
    expect(sideThreadState(task("t"))).toBe("idle");
  });
});

describe("sortSideThreads", () => {
  it("puts attention states first, then newest activity", () => {
    const sorted = sortSideThreads([
      task("idle-old", { createdAt: 10 }),
      task("unread", { createdAt: 20, unread: true }),
      task("working", { createdAt: 5, busy: true }),
      task("idle-new", { createdAt: 30 }),
    ]);
    expect(sorted.map((entry) => entry.threadId)).toEqual(["working", "unread", "idle-new", "idle-old"]);
  });
});

describe("canBranchIntoSideThread", () => {
  it("accepts a text message for a local viewer", () => {
    expect(canBranchIntoSideThread(message(), { remote: false })).toBe(true);
  });

  it("refuses remote viewers, withdrawn, optimistic and empty messages", () => {
    expect(canBranchIntoSideThread(message(), { remote: true })).toBe(false);
    expect(canBranchIntoSideThread(message({ deletedAt: 1 }), { remote: false })).toBe(false);
    expect(canBranchIntoSideThread(message({ id: "optimistic-1" }), { remote: false })).toBe(false);
    expect(canBranchIntoSideThread(message({ text: "  " }), { remote: false })).toBe(false);
    expect(canBranchIntoSideThread(message({ text: undefined, attachments: [{ kind: "file", path: "/a", name: "a" } as never] }), { remote: false })).toBe(true);
  });
});

describe("sideThreadSeed", () => {
  it("titles from the message and quotes it with its author", () => {
    const { title, seed } = sideThreadSeed(message({ text: "Ship the launch plan. More detail follows." }), "Agent", "You");
    expect(title).toBe("Ship the launch plan.");
    expect(seed).toContain("You said:");
    expect(seed).toContain("> Ship the launch plan. More detail follows.");
  });

  it("attributes a bot message to the bot, not the person", () => {
    const { seed } = sideThreadSeed(message({ role: "bot", text: "Done." }), "Agent", "You");
    expect(seed).toContain("Agent said:");
  });

  it("still opens a thread for an attachment-only message", () => {
    const { seed } = sideThreadSeed(message({ text: undefined, attachments: [{ kind: "file", path: "/a", name: "a" } as never] }), "Agent", "You");
    expect(seed.trim().length).toBeGreaterThan(0);
  });
});
