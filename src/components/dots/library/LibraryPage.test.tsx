// @vitest-environment happy-dom
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  dispatch: vi.fn(),
  api: vi.fn(async (path: string) => {
    if (path === "/api/bot-presets") return { presets: [] };
    if (path === "/api/team-library/catalog") return { teams: [] };
    if (path === "/api/org-library") return { organization: null, packages: [] };
    return {};
  }),
}));
vi.mock("@/state/store", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/state/store")>(),
  useStore: () => ({
    state: { bots: [], routines: [], selectedId: null, config: {} },
    dispatch: fixture.dispatch,
  }),
  api: (...args: unknown[]) => fixture.api(...(args as [string])),
}));
vi.mock("@/lib/thread-preferences", () => ({ useShowThreads: () => false }));

const { LibraryPage } = await import("./LibraryPage");

let host: HTMLDivElement;
let root: Root;

async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 0));
  flushSync(() => undefined);
}

function button(label: string): HTMLButtonElement {
  const found = [...host.querySelectorAll("button")].find((candidate) => candidate.textContent?.includes(label));
  if (!found) throw new Error(`no button matching ${label}`);
  return found;
}

function click(element: Element) {
  flushSync(() => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

describe("dots LibraryPage", () => {
  beforeEach(() => {
    fixture.dispatch.mockClear();
    fixture.api.mockClear();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    flushSync(() => root.render(createElement(LibraryPage)));
  });
  afterEach(() => {
    flushSync(() => root.unmount());
    host.remove();
  });

  it("renders the automations tab by default and the other shelves on demand", async () => {
    await settle();
    expect(host.textContent).toContain("Automations");
    expect(fixture.api).toHaveBeenCalledWith("/api/bot-presets", { background: true });

    click(button("Templates"));
    await settle();
    expect(host.textContent).toContain("No templates yet");

    click(button("Shared"));
    await settle();
    expect(host.textContent).toContain("Nothing shared yet");
    expect(fixture.api).toHaveBeenCalledWith("/api/team-library/catalog", { background: true });
    expect(fixture.api).toHaveBeenCalledWith("/api/org-library", { background: true });
  });

  it("opens the marketplace surface from the header action", async () => {
    await settle();
    click(button("Open Marketplace"));
    expect(fixture.dispatch).toHaveBeenCalledWith({ type: "showSurface", surface: "marketplace" });
  });
});
