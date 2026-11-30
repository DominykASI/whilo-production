import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/state/store", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/state/store")>(),
  useStore: () => ({ state: { instances: [] }, dispatch: vi.fn() }),
}));

import { ProviderLimits } from "./ProviderLimits";

describe("ProviderLimits", () => {
  it("renders the limits section shell while the first read is in flight", () => {
    const html = renderToStaticMarkup(createElement(ProviderLimits));
    expect(html).toContain("Usage limits");
    expect(html).toContain("Loading provider usage");
  });
});
