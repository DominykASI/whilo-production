// @vitest-environment happy-dom
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  dispatch: vi.fn(),
}));
vi.mock("@/state/store", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/state/store")>(),
  useStore: () => ({ state: {}, dispatch: fixture.dispatch }),
}));
vi.mock("@/lib/highlevel-status", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/highlevel-status")>(),
  preloadHighLevelStatus: async () => ({ state: "signed-out" }),
}));

const { CrmPage } = await import("./CrmPage");
const { CRM_STORAGE_KEY } = await import("./crm-store");

let host: HTMLDivElement;
let root: Root;

function render() {
  flushSync(() => root.render(createElement(CrmPage)));
}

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

describe("dots CrmPage", () => {
  beforeEach(() => {
    localStorage.clear();
    fixture.dispatch.mockClear();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });
  afterEach(() => {
    flushSync(() => root.unmount());
    host.remove();
  });

  it("lists seeded demo contacts and switches tabs", async () => {
    render();
    await settle();
    expect(host.textContent).toContain("Ana Ribeiro");
    expect(host.textContent).toContain("Demo data");
    click(button("Pipeline"));
    await settle();
    expect(host.querySelectorAll(".dcr-pipeline-col")).toHaveLength(4);
    click(button("Activity"));
    await settle();
    expect(host.textContent).toContain("was added");
  });

  it("adds a contact through the drawer and persists it", async () => {
    render();
    await settle();
    click(button("Add contact"));
    await settle();
    const nameInput = host.querySelector<HTMLInputElement>(".dcr-field");
    expect(nameInput).toBeTruthy();
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    flushSync(() => {
      setValue!.call(nameInput, "Maria Demo");
      nameInput!.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await settle();
    click(button("Save"));
    await settle();
    expect(host.textContent).toContain("Maria Demo");
    const stored = JSON.parse(localStorage.getItem(CRM_STORAGE_KEY)!);
    expect(stored.contacts.some((contact: { name: string }) => contact.name === "Maria Demo")).toBe(true);
  });

  it("filters contacts by search", async () => {
    render();
    await settle();
    const search = host.querySelector<HTMLInputElement>("input[aria-label]");
    expect(search).toBeTruthy();
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    flushSync(() => {
      setValue!.call(search, "Clínica Sorriso");
      search!.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await settle();
    expect(host.textContent).toContain("Ana Ribeiro");
    expect(host.textContent).not.toContain("Henrique Sales");
  });
});
