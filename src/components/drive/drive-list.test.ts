import { describe, expect, it } from "vitest";

import type { WireDriveDoc } from "@/lib/drive";
import { checkDriveImportFile, filterDriveDocs, isDriveDocFilterActive, sortDriveDocsBy } from "./drive-list";

const doc = (over: Partial<WireDriveDoc>): WireDriveDoc => ({
  id: "d1",
  title: "Doc",
  kind: "document",
  content: "",
  author: { type: "person", id: "p", name: "Ana" },
  createdAt: 1,
  updatedAt: 1,
  ...over,
});

const file = (over: Partial<{ name: string; size: number; type: string; text: () => Promise<string> }>) => ({
  name: "notes.md",
  size: 10,
  type: "text/markdown",
  text: async () => "# Hello\n\nBody",
  ...over,
});

describe("filterDriveDocs", () => {
  const docs = [
    doc({ id: "a", title: "Q3 report", kind: "report", content: "Revenue grew", author: { type: "agent", id: "scout", name: "Scout" } }),
    doc({ id: "b", title: "Auth diff", kind: "diff", content: "- old\n+ new", author: { type: "person", id: "p", name: "Ana" } }),
  ];

  it("keeps every doc with an empty filter and reports it inactive", () => {
    expect(filterDriveDocs(docs, { query: "  ", kind: "all" })).toHaveLength(2);
    expect(isDriveDocFilterActive({ query: "", kind: "all" })).toBe(false);
  });

  it("matches the query against title, author and content, case-insensitively", () => {
    expect(filterDriveDocs(docs, { query: "q3", kind: "all" }).map((d) => d.id)).toEqual(["a"]);
    expect(filterDriveDocs(docs, { query: "scout", kind: "all" }).map((d) => d.id)).toEqual(["a"]);
    expect(filterDriveDocs(docs, { query: "grew", kind: "all" }).map((d) => d.id)).toEqual(["a"]);
    expect(filterDriveDocs(docs, { query: "zzz", kind: "all" })).toEqual([]);
  });

  it("narrows by kind chip on top of the query", () => {
    expect(filterDriveDocs(docs, { query: "", kind: "diff" }).map((d) => d.id)).toEqual(["b"]);
    expect(filterDriveDocs(docs, { query: "report", kind: "diff" })).toEqual([]);
    expect(isDriveDocFilterActive({ query: "", kind: "diff" })).toBe(true);
  });
});

describe("sortDriveDocsBy", () => {
  it("sorts by title A–Z and keeps the recent order for the default", () => {
    const docs = [doc({ id: "b", title: "Beta", updatedAt: 9 }), doc({ id: "a", title: "Alpha", updatedAt: 1 })];
    expect(sortDriveDocsBy(docs, "title").map((d) => d.id)).toEqual(["a", "b"]);
    expect(sortDriveDocsBy(docs, "recent").map((d) => d.id)).toEqual(["b", "a"]);
  }, 30000);
});

describe("checkDriveImportFile", () => {
  it("turns a Markdown file into a draft titled by its name", async () => {
    const result = await checkDriveImportFile(file({ name: "weekly-report.md", text: async () => "# Week 1\n\nDid things." }));
    expect(result).toEqual({ ok: true, title: "weekly-report", content: "# Week 1\n\nDid things." });
  });

  it("falls back to the first heading when the name gives nothing", async () => {
    const result = await checkDriveImportFile(file({ name: ".md", text: async () => "# Launch plan\n\nSteps." }));
    expect(result).toEqual({ ok: true, title: "Launch plan", content: "# Launch plan\n\nSteps." });
  });

  it("refuses non-text files, oversized files and unreadable reads", async () => {
    expect(await checkDriveImportFile(file({ name: "chart.png", type: "image/png" }))).toEqual({ ok: false, error: "unsupported" });
    expect(await checkDriveImportFile(file({ size: 300 * 1024 }))).toEqual({ ok: false, error: "tooLarge" });
    expect(await checkDriveImportFile(file({ text: async () => { throw new Error("gone"); } }))).toEqual({ ok: false, error: "unreadable" });
  });
});
