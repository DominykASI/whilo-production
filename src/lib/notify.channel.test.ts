import { afterEach, describe, expect, it, vi } from "vitest";

const sounds = vi.hoisted(() => ({ enabled: true, finished: true }));
vi.mock("./notification-preferences", () => ({
  notificationSoundsEnabled: () => sounds.enabled,
  finishedNotificationsEnabled: () => sounds.finished,
}));

import { showNotification, type NotifyFrame } from "./notify";
import { setChannelNoticeOverride } from "./channel-notice-prefs";

const frame: NotifyFrame = {
  kind: "mention",
  botId: "bot-1",
  botName: "Maus",
  threadId: "thread-1",
  title: "Maus mentioned you",
  body: "hey",
};

function installNotification(permission: NotificationPermission = "granted") {
  const notices: unknown[] = [];
  class FakeNotification { static permission = permission; static requestPermission = vi.fn(); constructor(...args: unknown[]) { notices.push(args); } onclick: (() => void) | null = null; }
  vi.stubGlobal("Notification", FakeNotification);
  vi.stubGlobal("document", { hasFocus: () => false });
  vi.stubGlobal("window", { focus: vi.fn() });
  return { notices };
}

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); sounds.enabled = true; sounds.finished = true; });

describe("channel notification overrides", () => {
  it("mutes a channel category while global category stays on", async () => {
    localStorage.clear();
    vi.resetModules();
    const { setChannelNoticeOverride: setCh } = await import("./channel-notice-prefs");
    const { showNotification: show } = await import("./notify");
    const { notices } = installNotification();
    setCh("g1", "mentions", false);
    show(frame, vi.fn(), null, null, "g1");
    expect(notices).toHaveLength(0);
    // other channel still shows
    show(frame, vi.fn(), null, null, "g2");
    expect(notices).toHaveLength(1);
  });

  it("does not mute when no channelId passed", async () => {
    localStorage.clear();
    vi.resetModules();
    const { setChannelNoticeOverride: setCh } = await import("./channel-notice-prefs");
    const { showNotification: show } = await import("./notify");
    const { notices } = installNotification();
    setCh("g1", "mentions", false);
    show(frame, vi.fn());
    expect(notices).toHaveLength(1);
  });
});
