import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

import { auditActorText, auditQuery, describeAuditEntry, type AuditEntry } from "@/lib/audit";
import { setLocale } from "@/lib/i18n";
import { AuditRow } from "./AuditPanel";

afterEach(() => setLocale("en"));

const rename: AuditEntry = {
  at: "2026-11-04T09:00:00.000Z",
  actor: "boss@example.test",
  action: "channel.update",
  groupId: "g1",
  name: "dev",
  changed: ["name", "memberIds"],
  before: { name: "old", memberIds: ["b1"] },
  after: { name: "dev", memberIds: ["b1", "b2"] },
};
const botCreate: AuditEntry = {
  at: "2026-11-03T09:00:00.000Z",
  actor: "Chief",
  via: "bot",
  action: "channel.create",
  groupId: "g2",
  name: "ops",
};

describe("audit helpers", () => {
  it("builds the query the panel sends, leaving empty filters out", () => {
    expect(auditQuery({ action: "", from: "", to: "" })).toBe("");
    expect(auditQuery({ action: "channel.delete", from: "2026-11-01", to: "2026-11-04" }))
      .toBe("?action=channel.delete&from=2026-11-01&to=2026-11-04");
  });

  it("says what happened in the reader's words", () => {
    expect(describeAuditEntry(rename)).toBe("Changed a channel: dev");
    expect(describeAuditEntry(botCreate)).toBe("Created a channel: ops");
    expect(auditActorText(botCreate)).toBe("Chief · via a bot's room tool");
    expect(auditActorText(rename)).toBe("boss@example.test");
  });
});

describe("audit row", () => {
  it("shows who did what and offers the changed values", () => {
    const html = renderToStaticMarkup(createElement(AuditRow, { entry: rename }));
    expect(html).toContain("boss@example.test");
    expect(html).toContain("Changed a channel: dev");
    expect(html).toContain("Changed: name, memberIds");
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('data-audit-entry="channel.update"');
  });

  it("marks a bot's own room tool", () => {
    const html = renderToStaticMarkup(createElement(AuditRow, { entry: botCreate }));
    expect(html).toContain("Chief · via a bot&#x27;s room tool");
    expect(html).not.toContain("aria-expanded");
  });
});
