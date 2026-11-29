import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHANNEL_NOTICE_OVERRIDES_KEY,
  channelMutedCount,
  channelNoticeMap,
  channelNoticeOverride,
  readChannelNoticeMap,
  setChannelNoticeOverride,
  useChannelNoticeMap,
} from "./channel-notice-prefs";

beforeEach(() => { localStorage.clear(); vi.resetModules(); });
afterEach(() => { localStorage.clear(); });

describe("channel notice prefs", () => {
  it("defaults to everything on", () => {
    expect(channelNoticeMap()).toEqual({});
    expect(channelNoticeOverride("g1", "mentions")).toBe(true);
    expect(channelMutedCount("g1")).toBe(0);
  });

  it("mutes and restores a category per channel", async () => {
    setChannelNoticeOverride("g1", "mentions", false);
    expect(channelNoticeOverride("g1", "mentions")).toBe(false);
    expect(channelNoticeOverride("g1", "replies")).toBe(true);
    expect(channelMutedCount("g1")).toBe(1);
    expect(JSON.parse(localStorage.getItem(CHANNEL_NOTICE_OVERRIDES_KEY) ?? "{}")).toEqual({ g1: { mentions: false } });
    // persists
    vi.resetModules();
    const fresh = await import("./channel-notice-prefs");
    expect(fresh.channelNoticeOverride("g1", "mentions")).toBe(false);
    fresh.setChannelNoticeOverride("g1", "mentions", true);
    expect(fresh.channelNoticeMap()).toEqual({});
  });

  it("isolates channels", () => {
    setChannelNoticeOverride("g1", "mentions", false);
    expect(channelNoticeOverride("g2", "mentions")).toBe(true);
  });

  it("cleans malformed stored data", () => {
    expect(readChannelNoticeMap(null)).toEqual({});
    expect(readChannelNoticeMap("x")).toEqual({});
    expect(readChannelNoticeMap({ g1: { mentions: false, unknown: false, replies: true } })).toEqual({ g1: { mentions: false } });
  });

  it("exposes a hook", () => {
    expect(typeof useChannelNoticeMap).toBe("function");
  });
});
