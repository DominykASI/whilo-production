import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { UpdateToastCard } from "./UpdateToast";

function card(overrides: Partial<Parameters<typeof UpdateToastCard>[0]> = {}): string {
  return renderToStaticMarkup(
    createElement(UpdateToastCard, {
      version: "0.1.147",
      notes: ["First highlight", "Second highlight"],
      onRefresh: () => {},
      onDismiss: () => {},
      ...overrides,
    }),
  );
}

describe("UpdateToastCard", () => {
  it("names the new version, lists its highlights and offers Refresh", () => {
    const html = card();
    expect(html).toContain("0.1.147 is available");
    expect(html).toContain("First highlight");
    expect(html).toContain("Second highlight");
    expect(html).toContain("Refresh</button>");
    expect(html).toContain("Release notes");
  });

  it("still works with no highlights", () => {
    const html = card({ notes: [] });
    expect(html).toContain("0.1.147 is available");
    expect(html).toContain("Refresh</button>");
  });
});
