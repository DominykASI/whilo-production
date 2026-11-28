import { describe, expect, it } from "vitest";
import type { InboxRow, InboxView } from "../../../shared/inbox";
import { presentSources, rowsOfSource, sourcesOf } from "./inbox-view";

const row = (patch: Partial<InboxRow>): InboxRow => ({
  id: "r", kind: "message", tab: "info", from: { name: "Dana" }, text: "hi", at: 1, unread: false, ...patch,
});

describe("sourcesOf", () => {
  it("reads a teammate's message as people", () => {
    expect(sourcesOf(row({ from: { name: "Dana", email: "d@x" } }))).toEqual(["people"]);
  });
  it("reads a bot's message as agents", () => {
    expect(sourcesOf(row({ from: { name: "Nova", botId: "b1" } }))).toEqual(["agents"]);
  });
  it("reads a relayed message as agents too", () => {
    expect(sourcesOf(row({ from: { name: "Dana", email: "d@x" }, workingFor: { botId: "b1", name: "Nova" } }))).toEqual(["agents"]);
  });
  it("reads a connector ask as apps", () => {
    const connector = { slug: "gmail", label: "Gmail", description: "", status: "required", resumeKey: "k" } as never;
    expect(sourcesOf(row({ kind: "ask", connector }))).toContain("apps");
  });
  it("reads a routine's report as results", () => {
    expect(sourcesOf(row({ kind: "result", from: { name: "Nova", botId: "b1" } }))).toEqual(["results", "agents"]);
  });
});

describe("presentSources", () => {
  it("only offers the sources the inbox actually holds, in a stable order", () => {
    const view = {
      botId: null, threadId: null, anchor: null,
      rows: [row({ from: { name: "Dana", email: "d@x" } }), row({ id: "b", from: { name: "Nova", botId: "b1" } })],
    } as InboxView;
    expect(presentSources(view)).toEqual(["people", "agents"]);
  });
  it("skips done lines", () => {
    const view = { botId: null, threadId: null, anchor: null, rows: [row({ tab: "done", kind: "notice" })] } as InboxView;
    expect(presentSources(view)).toEqual([]);
  });
});

describe("rowsOfSource", () => {
  const rows = [row({ from: { name: "Dana", email: "d@x" } }), row({ id: "b", from: { name: "Nova", botId: "b1" } })];
  it("keeps only the picked source", () => {
    expect(rowsOfSource(rows, "agents").map((r) => r.id)).toEqual(["b"]);
  });
  it("keeps every row when no source is picked", () => {
    expect(rowsOfSource(rows, null)).toHaveLength(2);
  });
});
