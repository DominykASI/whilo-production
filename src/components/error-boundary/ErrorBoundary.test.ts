// @vitest-environment happy-dom
import { act, createElement, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ErrorBoundary } from "./ErrorBoundary";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Broken() {
  useEffect(() => {
    throw new TypeError("panel.state is not a function");
  }, []);
  return createElement("p", null, "the panel");
}

let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });

describe("ErrorBoundary", () => {
  it("keeps the rest of the page up, with retry and report, when one panel throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    act(() => root.render(createElement("div", null,
      createElement("p", null, "sibling"),
      createElement(ErrorBoundary, { label: "Computer panel" }, createElement(Broken)),
    )));
    await settle();
    expect(host.textContent).toContain("sibling");
    expect(host.textContent).toContain("This panel hit an error.");
    expect(host.textContent).toContain("panel.state is not a function");
    const alert = host.querySelector("[role='alert']");
    expect(alert).not.toBeNull();
    expect(alert?.getAttribute("aria-label")).toBe("Computer panel");
  });

  it("shows the panel itself while nothing throws", () => {
    act(() => root.render(createElement(ErrorBoundary, null, createElement("p", null, "the panel"))));
    expect(host.textContent).toBe("the panel");
  });

  it("reports through the feedback link", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    act(() => root.render(createElement(ErrorBoundary, null, createElement(Broken))));
    await settle();
    const report = [...host.querySelectorAll("button")].find((button) => button.textContent === "Report");
    act(() => report?.dispatchEvent(new window.MouseEvent("click", { bubbles: true })));
    await settle();
    expect(open).toHaveBeenCalledWith(expect.stringContaining("discord"), "_blank", "noopener,noreferrer");
  });

  it("retries the panel when the person asks", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let broken = true;
    function MaybeBroken() {
      useEffect(() => {
        if (broken) throw new Error("boom");
      }, []);
      return createElement("p", null, "recovered");
    }
    act(() => root.render(createElement(ErrorBoundary, { resetKey: broken }, createElement(MaybeBroken))));
    await settle();
    expect(host.textContent).toContain("This panel hit an error.");
    broken = false;
    act(() => root.render(createElement(ErrorBoundary, { resetKey: broken }, createElement(MaybeBroken))));
    await settle();
    expect(host.textContent).toContain("recovered");
  });
});
