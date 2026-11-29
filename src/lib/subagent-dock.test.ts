import { describe, expect, it } from "vitest";
import type { Bot, Task } from "@/state/store";
import { activeSubagentCount, collectSubagentGroups, SUBAGENT_RECENT_MS } from "@/lib/subagent-dock";

const NOW = 1_800_000_000_000;

const bot = (id: string, name: string, extra: Partial<Bot> = {}): Bot =>
  ({ id, name, threadId: `${id}-main`, title: name, tasks: [], messages: [], ...extra }) as Bot;

const task = (threadId: string, extra: Partial<Task> = {}): Task =>
  ({ threadId, title: threadId, createdAt: NOW - 60_000, ...extra }) as Task;

describe("collectSubagentGroups", () => {
  it("returns nothing when no bot delegated", () => {
    expect(collectSubagentGroups([bot("a", "Ada")], NOW)).toEqual([]);
  });

  it("lists a live awaiting row under the delegating bot", () => {
    const chief = bot("chief", "Chief", {
      tasks: [task("chief-t1", { awaiting: [{ botId: "dev", name: "Dev", status: "running", preview: "fix the bug" }] })],
    });
    const dev = bot("dev", "Dev");
    const groups = collectSubagentGroups([chief, dev], NOW);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.parent.id).toBe("chief");
    expect(groups[0]!.active).toBe(1);
    expect(groups[0]!.entries[0]).toMatchObject({
      childBotId: "dev", status: "running", preview: "fix the bug", parentThreadId: "chief-t1",
    });
  });

  it("maps every awaiting wire status onto a dock status", () => {
    const chief = bot("chief", "Chief", {
      awaiting: [
        { botId: "a", status: "queued" },
        { botId: "b", status: "waiting" },
        { botId: "c", status: "resume" },
      ],
    });
    const groups = collectSubagentGroups([chief, bot("a", "A"), bot("b", "B"), bot("c", "C")], NOW);
    expect(groups[0]!.entries.map((entry) => entry.status).sort()).toEqual(["queued", "running", "waiting"]);
  });

  it("reads bot-level awaiting rows onto the main-thread task without duplicating them", () => {
    const chief = bot("chief", "Chief", {
      awaiting: [{ botId: "dev", name: "Dev", status: "running" }],
      tasks: [
        task("chief-main"),
        task("chief-side", { awaiting: [{ botId: "qa", name: "QA", status: "queued" }] }),
      ],
    });
    const groups = collectSubagentGroups([chief, bot("dev", "Dev"), bot("qa", "QA")], NOW);
    expect(groups[0]!.entries.map((entry) => entry.childBotId).sort()).toEqual(["dev", "qa"]);

    const mirrored = bot("chief", "Chief", {
      awaiting: [{ botId: "dev", name: "Dev", status: "running" }],
      tasks: [task("chief-main", { awaiting: [{ botId: "dev", name: "Dev", status: "running" }] })],
    });
    expect(collectSubagentGroups([mirrored, bot("dev", "Dev")], NOW)[0]!.entries).toHaveLength(1);
  });

  it("derives spawned-thread status from the receiving bot's task", () => {
    const chief = bot("chief", "Chief");
    const dev = bot("dev", "Dev", {
      tasks: [
        task("dev-work", { openedBy: { botId: "chief", name: "Chief", at: NOW - 1000 }, busy: true, updatedAt: NOW }),
        task("dev-done", { openedBy: { botId: "chief", name: "Chief", at: NOW - 2000 }, closedBy: { botId: "dev", name: "Dev", at: NOW - 500 }, updatedAt: NOW - 500 }),
        task("dev-dead", { openedBy: { botId: "chief", name: "Chief", at: NOW - 3000 }, activity: "dead", updatedAt: NOW - 400 }),
      ],
    });
    const groups = collectSubagentGroups([chief, dev], NOW);
    const statuses = groups[0]!.entries.map((entry) => `${entry.threadId}:${entry.status}`);
    expect(statuses).toContain("dev-work:running");
    expect(statuses).toContain("dev-done:done");
    expect(statuses).toContain("dev-dead:failed");
    expect(groups[0]!.active).toBe(1);
  });

  it("enriches a live awaiting row with the spawned thread instead of duplicating it", () => {
    const chief = bot("chief", "Chief", {
      tasks: [task("chief-t1", { awaiting: [{ botId: "dev", name: "Dev", status: "running" }] })],
    });
    const dev = bot("dev", "Dev", {
      tasks: [task("dev-work", { openedBy: { botId: "chief", name: "Chief", at: NOW - 1000 }, busy: true, updatedAt: NOW })],
    });
    const groups = collectSubagentGroups([chief, dev], NOW);
    expect(groups[0]!.entries).toHaveLength(1);
    expect(groups[0]!.entries[0]).toMatchObject({ threadId: "dev-work", status: "running" });
  });

  it("drops finished threads older than the recent window", () => {
    const chief = bot("chief", "Chief");
    const dev = bot("dev", "Dev", {
      tasks: [task("old", {
        openedBy: { botId: "chief", name: "Chief", at: NOW - SUBAGENT_RECENT_MS - 10_000 },
        updatedAt: NOW - SUBAGENT_RECENT_MS - 10_000,
      })],
    });
    expect(collectSubagentGroups([chief, dev], NOW)).toEqual([]);
  });

  it("keeps a settled thread inside the recent window as done", () => {
    const chief = bot("chief", "Chief");
    const dev = bot("dev", "Dev", {
      tasks: [task("fresh", {
        openedBy: { botId: "chief", name: "Chief", at: NOW - 1000 },
        updatedAt: NOW - 1000,
      })],
    });
    const groups = collectSubagentGroups([chief, dev], NOW);
    expect(groups[0]!.entries[0]!.status).toBe("done");
    expect(groups[0]!.active).toBe(0);
  });

  it("ignores routine runs and threads whose opener left the fleet", () => {
    const dev = bot("dev", "Dev", {
      tasks: [
        task("run", { routineRunId: "r1", openedBy: { botId: "ghost", name: "Ghost", at: NOW }, busy: true }),
        task("orphan-parent", { openedBy: { botId: "gone", name: "Gone", at: NOW }, busy: true }),
      ],
    });
    expect(collectSubagentGroups([dev], NOW)).toEqual([]);
  });
});

describe("activeSubagentCount", () => {
  it("matches the dock's active count for one parent", () => {
    const chief = bot("chief", "Chief", {
      awaiting: [{ botId: "dev", status: "running" }, { botId: "qa", status: "queued" }],
    });
    const bots = [chief, bot("dev", "Dev"), bot("qa", "QA"), bot("other", "Other")];
    expect(activeSubagentCount(bots, "chief", NOW)).toBe(2);
    expect(activeSubagentCount(bots, "other", NOW)).toBe(0);
  });
});
