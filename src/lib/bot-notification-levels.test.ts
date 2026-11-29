// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BOT_NOTICE_LEVELS_KEY } from "./bot-notification-levels";

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
});

afterEach(() => {
  localStorage.clear();
});

async function fresh() {
  return import("./bot-notification-levels");
}

describe("bot notice levels", () => {
  it("defaults every agent to all when nothing is stored", async () => {
    const mod = await fresh();
    expect(mod.botNoticeLevel("bot-1")).toBe("all");
    expect(mod.botNoticeLevelMap()).toEqual({});
  });

  it("stores a per-agent level under whilo-notif-levels", async () => {
    const mod = await fresh();
    mod.setBotNoticeLevel("bot-1", "mute");
    expect(JSON.parse(localStorage.getItem(BOT_NOTICE_LEVELS_KEY) ?? "{}")).toEqual({ "bot-1": "mute" });
    expect(mod.botNoticeLevel("bot-1")).toBe("mute");
    expect(mod.botNoticeLevel("bot-2")).toBe("all");
  });

  it("null removes the agent's own level so it follows the default again", async () => {
    const mod = await fresh();
    mod.setDefaultBotNoticeLevel("mentions");
    mod.setBotNoticeLevel("bot-1", "mute");
    expect(mod.botNoticeLevel("bot-1")).toBe("mute");
    mod.setBotNoticeLevel("bot-1", null);
    expect(mod.botNoticeLevel("bot-1")).toBe("mentions");
    expect(mod.botNoticeLevelMap()["bot-1"]).toBeUndefined();
  });

  it("keeps the change visible after a module reload", async () => {
    const mod = await fresh();
    mod.setBotNoticeLevel("bot-1", "completions");
    vi.resetModules();
    const reloaded = await fresh();
    expect(reloaded.botNoticeLevel("bot-1")).toBe("completions");
  });

  it("drops unknown keys and invalid values from a stored record", async () => {
    localStorage.setItem(
      BOT_NOTICE_LEVELS_KEY,
      JSON.stringify({ "bot-1": "mute", "bot-2": "loud", default: "mentions", "": "all", junk: 42 }),
    );
    const mod = await fresh();
    expect(mod.botNoticeLevelMap()).toEqual({ "bot-1": "mute", default: "mentions" });
  });

  it("reads a corrupted record as empty", async () => {
    localStorage.setItem(BOT_NOTICE_LEVELS_KEY, "{not json");
    const mod = await fresh();
    expect(mod.botNoticeLevelMap()).toEqual({});
    expect(mod.botNoticeLevel("bot-1")).toBe("all");
  });

  it("reads a non-object record as empty", async () => {
    localStorage.setItem(BOT_NOTICE_LEVELS_KEY, JSON.stringify(["mute"]));
    const mod = await fresh();
    expect(mod.botNoticeLevelMap()).toEqual({});
  });
});

describe("botNoticeAllows", () => {
  it("passes every kind at the all level", async () => {
    const mod = await fresh();
    for (const kind of ["done", "mention", "approval", "routine-failed", "spend", "unknown-kind"]) {
      expect(mod.botNoticeAllows("bot-1", kind)).toBe(true);
    }
  });

  it("blocks everything but needs-you and mentions at the mentions level", async () => {
    const mod = await fresh();
    mod.setBotNoticeLevel("bot-1", "mentions");
    expect(mod.botNoticeAllows("bot-1", "mention")).toBe(true);
    expect(mod.botNoticeAllows("bot-1", "approval")).toBe(true);
    expect(mod.botNoticeAllows("bot-1", "question")).toBe(true);
    expect(mod.botNoticeAllows("bot-1", "done")).toBe(false);
    expect(mod.botNoticeAllows("bot-1", "wait")).toBe(false);
    expect(mod.botNoticeAllows("bot-1", "routine-failed")).toBe(false);
  });

  it("passes only replies-category kinds at the completions level", async () => {
    const mod = await fresh();
    mod.setBotNoticeLevel("bot-1", "completions");
    expect(mod.botNoticeAllows("bot-1", "done")).toBe(true);
    expect(mod.botNoticeAllows("bot-1", "delegation-settled")).toBe(true);
    expect(mod.botNoticeAllows("bot-1", "brief")).toBe(true);
    expect(mod.botNoticeAllows("bot-1", "mention")).toBe(false);
    expect(mod.botNoticeAllows("bot-1", "approval")).toBe(false);
    expect(mod.botNoticeAllows("bot-1", "routine-failed")).toBe(false);
  });

  it("blocks every agent notice at the mute level", async () => {
    const mod = await fresh();
    mod.setBotNoticeLevel("bot-1", "mute");
    for (const kind of ["done", "mention", "approval", "routine-failed", "question"]) {
      expect(mod.botNoticeAllows("bot-1", kind)).toBe(false);
    }
  });

  it("always lets spend through, whatever the level", async () => {
    const mod = await fresh();
    mod.setBotNoticeLevel("bot-1", "mute");
    expect(mod.botNoticeAllows("bot-1", "spend")).toBe(true);
  });

  it("never mutes a kind this build does not know", async () => {
    const mod = await fresh();
    mod.setBotNoticeLevel("bot-1", "completions");
    expect(mod.botNoticeAllows("bot-1", "a-future-kind")).toBe(true);
  });

  it("applies the default level to agents without their own", async () => {
    const mod = await fresh();
    mod.setDefaultBotNoticeLevel("mute");
    expect(mod.botNoticeAllows("bot-9", "done")).toBe(false);
    mod.setBotNoticeLevel("bot-9", "all");
    expect(mod.botNoticeAllows("bot-9", "done")).toBe(true);
  });
});

describe("levels vocabulary", () => {
  it("exposes the four real levels", async () => {
    const mod = await fresh();
    expect(mod.BOT_NOTICE_LEVELS).toEqual(["all", "mentions", "completions", "mute"]);
    expect(mod.DEFAULT_NOTICE_LEVEL).toBe("all");
  });
});
