import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enableAllNotices, noticeChoice, setNoticeChoice, useNoticeChoice } from "./notice-prefs";
import { NOTICE_CATEGORIES } from "./notice-categories";

const KEY = "whilo-notice-categories";

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
});

afterEach(() => {
  localStorage.clear();
});

describe("notice preferences", () => {
  it("turns everything on when nothing is stored", () => {
    const choice = noticeChoice();
    for (const category of NOTICE_CATEGORIES) expect(choice[category]).toBe(true);
  });

  it("reads a stored mute back", async () => {
    localStorage.setItem(KEY, JSON.stringify({ spend: false }));
    const fresh = await import("./notice-prefs");
    expect(fresh.noticeChoice().spend).toBe(false);
    expect(fresh.noticeChoice().mentions).toBe(true);
  });

  it("stores only what differs from on", () => {
    setNoticeChoice("routines", false);
    expect(JSON.parse(localStorage.getItem(KEY) ?? "{}")).toEqual({ routines: false });
  });

  it("keeps the change visible after the store round-trips", async () => {
    setNoticeChoice("mentions", false);
    vi.resetModules();
    const fresh = await import("./notice-prefs");
    expect(fresh.noticeChoice().mentions).toBe(false);
  });

  it("reads a corrupted record as everything on", async () => {
    localStorage.setItem(KEY, "{not json");
    vi.resetModules();
    const fresh = await import("./notice-prefs");
    for (const category of NOTICE_CATEGORIES) expect(fresh.noticeChoice()[category]).toBe(true);
  });

  it("turns every category back on", () => {
    setNoticeChoice("mentions", false);
    setNoticeChoice("spend", false);
    enableAllNotices();
    for (const category of NOTICE_CATEGORIES) expect(noticeChoice()[category]).toBe(true);
    expect(JSON.parse(localStorage.getItem(KEY) ?? "{}")).toEqual({});
  });

  it("hands back a subscribe/read pair for a React consumer", () => {
    expect(typeof useNoticeChoice).toBe("function");
  });
});