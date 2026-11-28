import { describe, expect, it } from "vitest";
import { collectThreads, countsOf, filterThreads, groupThreads } from "@/lib/thread-list";
import type { GroupTask, WireGroup } from "../../shared/wire.ts";

const task = (threadId: string, extra: Partial<GroupTask> = {}): GroupTask => ({
  threadId,
  title: threadId,
  createdAt: 1_000,
  ...extra,
});

const room = (id: string, tasks: GroupTask[], extra: Partial<WireGroup> = {}): WireGroup =>
  ({
    id,
    name: `#${id}`,
    threadId: tasks[0]?.threadId ?? "",
    tasks,
    memberIds: ["me"],
    defaultResponder: { kind: "everyone" },
    bulletin: "",
    unread: false,
    createdAt: 1_000,
    ...extra,
  }) as WireGroup;

describe("collectThreads", () => {
  it("returns nothing for an empty workspace", () => {
    expect(collectThreads([])).toEqual([]);
  });

  it("flattens every task of every room", () => {
    const items = collectThreads([room("a", [task("a1"), task("a2")]), room("b", [task("b1")])]);
    expect(items.map((item) => item.threadId)).toEqual(["a1", "a2", "b1"]);
  });

  it("leaves direct messages out, since a DM is one conversation and not a list", () => {
    const items = collectThreads([room("a", [task("a1")]), room("dm", [task("d1")], { dm: true })]);
    expect(items.map((item) => item.threadId)).toEqual(["a1"]);
  });

  it("orders by newest activity, falling back to when the thread was created", () => {
    const items = collectThreads([
      room("a", [task("old", { createdAt: 1 }), task("new", { createdAt: 2, updatedAt: 900 })]),
    ]);
    expect(items.map((item) => item.threadId)).toEqual(["new", "old"]);
  });

  it("keeps the list's own order for threads that share a timestamp", () => {
    const items = collectThreads([room("a", [task("first", { createdAt: 5 }), task("second", { createdAt: 5 })])]);
    expect(items.map((item) => item.threadId)).toEqual(["first", "second"]);
  });

  it("reads a thread archived at epoch zero as archived", () => {
    const [item] = collectThreads([room("a", [task("a1", { archivedAt: 0 })])]);
    expect(item?.archived).toBe(true);
  });

  it("takes the room's working flag only for the room's active thread", () => {
    const items = collectThreads([
      room("a", [task("active"), task("other")], { threadId: "active", busyBotId: "bot-1" }),
    ]);
    expect(items.find((item) => item.threadId === "active")?.working).toBe(true);
    expect(items.find((item) => item.threadId === "active")?.busyBotId).toBe("bot-1");
    expect(items.find((item) => item.threadId === "other")?.working).toBe(false);
  });

  it("lets a thread's own flags win over the room's", () => {
    const items = collectThreads([
      room("a", [task("active", { working: false })], { threadId: "active", busyBotId: "bot-1" }),
    ]);
    expect(items[0]?.working).toBe(false);
    expect(items[0]?.busyBotId).toBeNull();
  });

  it("carries the members so a row can be labelled without the store", () => {
    const [item] = collectThreads([room("a", [task("a1")], { memberIds: ["me", "bot-1"] })]);
    expect(item?.memberIds).toEqual(["me", "bot-1"]);
  });

  it("marks a thread whose card waits on the person", () => {
    const [item] = collectThreads([room("a", [task("a1", { activity: "waiting-on-you" })])]);
    expect(item?.waitingOnYou).toBe(true);
  });

  it("orders threads across rooms by newest activity, not room by room", () => {
    const items = collectThreads([
      room("a", [task("a-old", { createdAt: 10 })]),
      room("b", [task("b-new", { createdAt: 20 })]),
    ]);
    expect(items.map((item) => item.threadId)).toEqual(["b-new", "a-old"]);
  });

  it("trims a thread's title for the row", () => {
    const [item] = collectThreads([room("a", [task("a1", { title: "  Ship it  " })])]);
    expect(item?.title).toBe("Ship it");
  });

  it("reads a thread with no activity flag as not waiting on anyone", () => {
    const [item] = collectThreads([room("a", [task("a1")])]);
    expect(item?.waitingOnYou).toBe(false);
  });

  it("reads a thread whose own flags report no speaker as having none", () => {
    const items = collectThreads([
      room("a", [task("a1", { working: true })], { threadId: "a1", busyBotId: "bot-9" }),
    ]);
    expect(items[0]?.working).toBe(true);
    expect(items[0]?.busyBotId).toBeNull();
  });

  it("skips a room that carries no tasks at all", () => {
    expect(collectThreads([room("a", [])])).toEqual([]);
  });
});

describe("filterThreads", () => {
  const items = collectThreads([
    room("pricing", [task("t1", { title: "Ship the pricing page", createdAt: 3 })]),
    room("billing", [task("t2", { title: "Invoice export", createdAt: 2 }), task("t3", { title: "Old", createdAt: 1, archivedAt: 1_500 })]),
  ]);

  it("splits active from archived", () => {
    expect(filterThreads(items, { tab: "active" }).map((item) => item.threadId)).toEqual(["t1", "t2"]);
    expect(filterThreads(items, { tab: "archived" }).map((item) => item.threadId)).toEqual(["t3"]);
    expect(filterThreads(items, { tab: "all" })).toHaveLength(3);
  });

  it("matches the query against a thread's title", () => {
    expect(filterThreads(items, { tab: "all", query: "invoice" }).map((item) => item.threadId)).toEqual(["t2"]);
  });

  it("matches the query against the channel's name too", () => {
    expect(filterThreads(items, { tab: "all", query: "pricing" }).map((item) => item.threadId)).toEqual(["t1"]);
  });

  it("ignores case and surrounding spaces in the query", () => {
    expect(filterThreads(items, { tab: "all", query: "  INVOICE  " }).map((item) => item.threadId)).toEqual(["t2"]);
  });

  it("narrows to one channel", () => {
    expect(filterThreads(items, { tab: "all", groupId: "billing" }).map((item) => item.threadId)).toEqual(["t2", "t3"]);
  });

  it("keeps everything for a blank query", () => {
    expect(filterThreads(items, { tab: "all", query: "   " })).toHaveLength(3);
  });

  it("applies the tab, the channel and the query together", () => {
    expect(
      filterThreads(items, { tab: "archived", groupId: "billing", query: "old" }).map((item) => item.threadId),
    ).toEqual(["t3"]);
    expect(filterThreads(items, { tab: "active", groupId: "billing", query: "old" })).toEqual([]);
  });
});

describe("groupThreads", () => {
  it("groups rows by channel, channels in the order they first appear", () => {
    const items = collectThreads([room("a", [task("a1")]), room("b", [task("b1")])]);
    expect(groupThreads(items).map((group) => [group.groupId, group.items.length])).toEqual([
      ["a", 1],
      ["b", 1],
    ]);
  });

  it("keeps each channel's rows in the list's order", () => {
    const items = collectThreads([room("a", [task("a1", { createdAt: 1 }), task("a2", { createdAt: 2 })])]);
    expect(groupThreads(items)[0]?.items.map((item) => item.threadId)).toEqual(["a2", "a1"]);
  });

  it("merges a channel's rows even when other channels' newer threads interleave", () => {
    const items = collectThreads([
      room("a", [task("a-old", { createdAt: 1 }), task("a-new", { createdAt: 30 })]),
      room("b", [task("b-mid", { createdAt: 20 })]),
    ]);
    // Sorted by activity the rows interleave a, b, a; grouping still yields one section per channel.
    expect(groupThreads(items).map((group) => [group.groupId, group.items.map((item) => item.threadId)])).toEqual([
      ["a", ["a-new", "a-old"]],
      ["b", ["b-mid"]],
    ]);
  });

  it("returns nothing for an empty list", () => {
    expect(groupThreads([])).toEqual([]);
  });
});

describe("countsOf", () => {
  it("counts each tab", () => {
    const items = collectThreads([
      room("a", [task("a1"), task("a2", { archivedAt: 2_000 })]),
      room("b", [task("b1")]),
    ]);
    expect(countsOf(items)).toEqual({ active: 2, archived: 1, all: 3 });
  });

  it("counts an empty list as zeroes", () => {
    expect(countsOf([])).toEqual({ active: 0, archived: 0, all: 0 });
  });

  it("counts a list of only archived threads as zero active", () => {
    const items = collectThreads([room("a", [task("a1", { archivedAt: 5 }), task("a2", { archivedAt: 6 })])]);
    expect(countsOf(items)).toEqual({ active: 0, archived: 2, all: 2 });
  });
});