// @vitest-environment happy-dom
// The Drive view in a real DOM: rows open the viewer, the create form hands a checked draft up,
// and delete asks once before it reports.
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { WireDriveDoc } from "@/lib/drive";
import { DriveView, type DriveViewProps } from "./DrivePage";

const doc = (over: Partial<WireDriveDoc>): WireDriveDoc => ({
  id: "d1",
  title: "Q3 report",
  kind: "report",
  content: "# Summary\n\nRevenue grew.",
  author: { type: "agent", id: "scout", name: "Scout" },
  createdAt: 1,
  updatedAt: 2,
  ...over,
});

let host: HTMLDivElement;
let root: Root;

const handlers = () => ({
  onSelect: vi.fn(),
  onBack: vi.fn(),
  onNew: vi.fn(),
  onCancelNew: vi.fn(),
  onCreate: vi.fn(),
  onDelete: vi.fn(),
});

const render = (props: Partial<DriveViewProps> & { docs?: WireDriveDoc[]; selected?: WireDriveDoc | null; creating?: boolean }) => {
  const { docs = [], selected = null, creating = false, ...rest } = props;
  const h = { ...handlers(), ...rest };
  flushSync(() => root.render(createElement(DriveView, { docs, selected, creating, ...h })));
  return h;
};

const click = (element: Element | null) => {
  if (!element) throw new Error("nothing to click");
  flushSync(() => element.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })));
};
const type = (element: HTMLInputElement | HTMLTextAreaElement, value: string) => {
  const proto = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(element, value);
  element.dispatchEvent(new Event("input", { bubbles: true }));
};

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  flushSync(() => root.unmount());
  host.remove();
});

describe("DriveView", () => {
  it("lists documents with kind, author and excerpt, and opens one on click", () => {
    const report = doc({ id: "r1", title: "Q3 report" });
    const diff = doc({ id: "d2", title: "Auth diff", kind: "diff", content: "- old\n+ new", author: { type: "person", id: "p", name: "Ana" } });
    const h = render({ docs: [report, diff] });
    expect(document.body.textContent).toContain("Q3 report");
    expect(document.body.textContent).toContain("Auth diff");
    expect(document.body.textContent).toContain("Scout");
    expect(document.body.textContent).toContain("Revenue grew.");
    const row = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Auth diff")) ?? null;
    click(row);
    expect(h.onSelect).toHaveBeenCalledWith(diff);
  });

  it("filters the list with the search box and the kind chips", () => {
    const report = doc({ id: "r1", title: "Q3 report" });
    const diff = doc({ id: "d2", title: "Auth diff", kind: "diff", content: "- old\n+ new" });
    render({ docs: [report, diff] });
    const search = document.querySelector<HTMLInputElement>('input[type="search"]')!;
    type(search, "auth");
    expect(document.body.textContent).toContain("Auth diff");
    expect(document.body.textContent).not.toContain("Q3 report");
    type(search, "");
    const chip = [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Diff") ?? null;
    click(chip);
    expect(document.body.textContent).toContain("Auth diff");
    expect(document.body.textContent).not.toContain("Q3 report");
  });

  it("shows the empty state and opens the create form", () => {
    const h = render({ docs: [] });
    expect(document.body.textContent).toContain("No documents yet");
    click([...document.querySelectorAll("button")].find((b) => b.textContent?.includes("New document")) ?? null);
    expect(h.onNew).toHaveBeenCalled();
  });

  it("hands a checked draft to onCreate from the form", () => {
    const h = render({ docs: [], creating: true });
    const title = document.querySelector<HTMLInputElement>("input")!;
    const content = document.querySelector<HTMLTextAreaElement>("textarea")!;
    type(title, "  Org chart  ");
    type(content, "graph TD\n  A-->B");
    const kind = document.querySelector<HTMLSelectElement>("select")!;
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(kind, "diagram");
    kind.dispatchEvent(new Event("change", { bubbles: true }));
    const form = document.querySelector("form")!;
    flushSync(() => form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(h.onCreate).toHaveBeenCalledWith({ title: "Org chart", kind: "diagram", content: "graph TD\n  A-->B" });
  });

  it("renders the selected document read-only and asks before deleting", () => {
    const selected = doc({ id: "r1", title: "Q3 report", content: "# Summary\n\nRevenue grew." });
    const h = render({ docs: [selected], selected });
    expect(document.body.textContent).toContain("Q3 report");
    expect(document.body.textContent).toContain("Revenue grew.");
    click([...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Delete")) ?? null);
    expect(h.onDelete).not.toHaveBeenCalled();
    const confirm = [...document.querySelectorAll("button")].filter((b) => b.textContent?.trim() === "Delete").at(-1) ?? null;
    click(confirm);
    expect(h.onDelete).toHaveBeenCalledWith(selected);
  });
});
