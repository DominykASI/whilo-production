// The scheduled-message components render without a DOM (react-dom/server), so this runs under `bun test` and
// vitest alike: it pins the markup a person sees — the dialog's fields and the panel's pending/history split.

import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";

import { ScheduleSendDialog } from "./ScheduleSendDialog";
import { ScheduledMessageList, ScheduledMessagesPanel } from "./ScheduledMessagesPanel";
import type { ScheduledMessage } from "@/lib/scheduled";

const record = (over: Partial<ScheduledMessage> = {}): ScheduledMessage => ({
  id: "r1", kind: "bot", botId: "b1", threadId: "t1", text: "standup notes",
  sendAt: new Date(2026, 10, 5, 9, 0).getTime(), status: "pending", createdBy: "p", createdAt: 1, ...over,
});

describe("ScheduleSendDialog", () => {
  it("shows the title, a message box and a date-time picker", () => {
    const html = renderToStaticMarkup(createElement(ScheduleSendDialog, {
      target: { kind: "bot", botId: "b1", threadId: "t1", label: "Scout" },
      onClose: () => {},
    }));
    expect(html).toContain("Schedule send");
    expect(html).toContain("Scout");
    expect(html).toContain('type="datetime-local"');
    expect(html).toContain("Send at");
    expect(html).toContain("Schedule");
  });
});

describe("ScheduledMessageList", () => {
  it("lists pending messages with a cancel action and settled ones under history", () => {
    const html = renderToStaticMarkup(createElement(ScheduledMessageList, {
      records: [
        record(),
        record({ id: "r2", text: "sent one", status: "sent", sentAt: 5 }),
        record({ id: "r3", text: "canceled one", status: "canceled" }),
      ],
      onCancel: () => {},
    }));
    expect(html).toContain("standup notes");
    expect(html).toContain("Sends");
    expect(html).toContain(">Cancel<");
    expect(html).toContain("History (2)");
    expect(html).toContain("sent one");
    expect(html).toContain("canceled one");
    expect(html).toContain("Sent");
    expect(html).toContain("Canceled");
  });

  it("renders nothing extra for an empty list", () => {
    const html = renderToStaticMarkup(createElement(ScheduledMessageList, { records: [] }));
    expect(html).toBe("");
  });
});

describe("ScheduledMessagesPanel", () => {
  it("renders its shell with a loading state before the list arrives", () => {
    const html = renderToStaticMarkup(createElement(ScheduledMessagesPanel, {
      list: () => new Promise<ScheduledMessage[]>(() => {}),
      cancel: async () => record(),
    }));
    expect(html).toContain("Scheduled messages");
    expect(html).toContain("Loading…");
  });
});
