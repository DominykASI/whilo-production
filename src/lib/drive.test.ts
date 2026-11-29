import { describe, expect, it } from "vitest";

import {
  checkDriveDocDraft,
  driveDocExcerpt,
  DRIVE_CONTENT_MAX,
  DRIVE_TITLE_MAX,
  isDriveDocKind,
  requestDriveDocOpen,
  sortDriveDocs,
  takeDriveDocOpen,
  type WireDriveDoc,
} from "./drive";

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

describe("drive doc kinds", () => {
  it("accepts the five kinds and nothing else", () => {
    for (const kind of ["document", "report", "table", "diff", "diagram"]) expect(isDriveDocKind(kind)).toBe(true);
    expect(isDriveDocKind("spreadsheet")).toBe(false);
    expect(isDriveDocKind("")).toBe(false);
    expect(isDriveDocKind(undefined)).toBe(false);
  });
});

describe("checkDriveDocDraft", () => {
  it("trims the title, defaults the kind and keeps the content", () => {
    expect(checkDriveDocDraft({ title: "  Weekly report ", content: "# Hi" })).toEqual({
      ok: true,
      draft: { title: "Weekly report", kind: "document", content: "# Hi" },
    });
  });

  it("refuses an empty or overlong title, an unknown kind and oversized content", () => {
    expect(checkDriveDocDraft({ title: "   " })).toEqual({ ok: false, error: "title" });
    expect(checkDriveDocDraft({ title: "x".repeat(DRIVE_TITLE_MAX + 1) })).toEqual({ ok: false, error: "title" });
    expect(checkDriveDocDraft({ title: "x", kind: "spreadsheet" })).toEqual({ ok: false, error: "kind" });
    expect(checkDriveDocDraft({ title: "x", content: "a".repeat(DRIVE_CONTENT_MAX + 1) })).toEqual({ ok: false, error: "content" });
  });
});

describe("sortDriveDocs", () => {
  it("orders newest edit first and does not mutate the input", () => {
    const docs = [doc({ id: "a", updatedAt: 5 }), doc({ id: "b", updatedAt: 9 }), doc({ id: "c", updatedAt: 5, title: "A" })];
    const sorted = sortDriveDocs(docs);
    expect(sorted.map((d) => d.id)).toEqual(["b", "c", "a"]);
    expect(docs.map((d) => d.id)).toEqual(["a", "b", "c"]);
  });
});

describe("driveDocExcerpt", () => {
  it("joins the first lines and strips markdown markers", () => {
    const excerpt = driveDocExcerpt("# Title\n\nSome **bold** text with [a link](https://x.test).\n- a bullet");
    expect(excerpt).toContain("Title");
    expect(excerpt).toContain("bold");
    expect(excerpt).toContain("a link");
    expect(excerpt).not.toContain("https://x.test");
    expect(excerpt).not.toContain("#");
    expect(excerpt).not.toContain("**");
  });

  it("caps the length with an ellipsis and handles empty content", () => {
    expect(driveDocExcerpt("")).toBe("");
    expect(driveDocExcerpt("word ".repeat(60))).toMatch(/…$/);
    expect(driveDocExcerpt("word ".repeat(60)).length).toBeLessThanOrEqual(140);
  });
});

describe("drive doc open request", () => {
  it("hands the requested id to the next take and clears it", () => {
    requestDriveDocOpen("doc-9");
    expect(takeDriveDocOpen()).toBe("doc-9");
    expect(takeDriveDocOpen()).toBeNull();
  });
});
