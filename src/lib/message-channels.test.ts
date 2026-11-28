import { describe, expect, it } from "vitest";

import {
  MESSAGE_CHANNELS,
  channelView,
  messageChannelViews,
  phonesForChannel,
  type MessageChannel,
} from "./message-channels";
import type { PublicPhone } from "./phones";

const phone = (
  registration: Partial<PublicPhone["registration"]> = {},
  online = true,
): PublicPhone => ({
  key: "session:one",
  registration: {
    installId: "install-1",
    name: "Ada's iPhone",
    platform: "ios",
    appVersion: "1.0.0",
    timeZone: "UTC",
    capabilities: { messages: "full" },
    ...registration,
  },
  registeredAt: 0,
  seen: 0,
  lastUsedAt: null,
  online,
  busy: false,
});

const byId = (id: string): MessageChannel => {
  const channel = MESSAGE_CHANNELS.find((one) => one.id === id);
  if (!channel) throw new Error(`no channel ${id}`);
  return channel;
};

describe("message channels", () => {
  it("covers iMessage first, then Telegram, with phone and connector transports", () => {
    expect(MESSAGE_CHANNELS.map((channel) => channel.id)).toEqual(["imessage", "telegram", "whatsapp", "discord", "slack"]);
    expect(byId("imessage").transport).toBe("phone");
    expect(byId("imessage").phonePlatform).toBe("ios");
    expect(byId("telegram").transport).toBe("connector");
    expect(byId("telegram").connectorSlug).toBe("telegram");
  });

  it("marks iMessage ready only on an iPhone that allows messages", () => {
    expect(phonesForChannel(byId("imessage"), [phone()])).toHaveLength(1);
    expect(phonesForChannel(byId("imessage"), [phone({ platform: "android" })])).toHaveLength(0);
    expect(phonesForChannel(byId("imessage"), [phone({ capabilities: {} })])).toHaveLength(0);
    const view = channelView(byId("imessage"), {}, [phone({ name: "Ada's iPhone" }, false)]);
    expect(view.state).toBe("connected");
    expect(view.phone?.registration.name).toBe("Ada's iPhone");
  });

  it("prefers the online phone when several could carry a channel", () => {
    const offline = phone({ installId: "a", name: "Old iPhone" }, false);
    const online = phone({ installId: "b", name: "New iPhone" }, true);
    const view = channelView(byId("whatsapp"), {}, [offline, online]);
    expect(view.phone?.registration.name).toBe("New iPhone");
  });

  it("asks for a phone when none can carry a phone channel", () => {
    expect(channelView(byId("whatsapp"), {}, []).state).toBe("needs-phone");
    expect(channelView(byId("imessage"), {}, [phone({ platform: "android" })]).state).toBe("needs-phone");
  });

  it("reads connector channels from the connected-apps inventory", () => {
    expect(channelView(byId("telegram"), {}, []).state).toBe("connect");
    expect(channelView(byId("telegram"), { telegram: { connected: true } }, []).state).toBe("connected");
    expect(channelView(byId("telegram"), { telegram: { connected: false, pending: true } }, []).state).toBe("pending");
    expect(channelView(byId("telegram"), { telegram: { connected: true, accounts: [{ id: "a", status: "ACTIVE" }] } }, []).state).toBe("connected");
    expect(channelView(byId("telegram"), { telegram: { connected: true, accounts: [{ id: "a", status: "FAILED" }] } }, []).state).toBe("connect");
  });

  it("marks connector channels unavailable when the service is not configured", () => {
    expect(channelView(byId("telegram"), {}, [], false).state).toBe("unavailable");
    // Phone channels do not depend on the connector service.
    expect(channelView(byId("imessage"), {}, [phone()], false).state).toBe("connected");
  });

  it("lists every channel in catalog order", () => {
    const views = messageChannelViews({}, [phone()]);
    expect(views.map((view) => view.channel.id)).toEqual(MESSAGE_CHANNELS.map((channel) => channel.id));
  });
});
