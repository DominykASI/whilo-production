// Test-only DOM for `bun test`, which has no DOM. This module must be the test file's FIRST import:
// react-dom reads `window`/`document` while it is evaluated, and ES imports run before the importer's
// own statements, so registering here is the only way the globals exist in time. Under vitest the
// happy-dom environment is already up (`document` defined) and this does nothing. It populates globals
// the way vitest's own populateGlobal does: window keys become accessors onto the happy-dom window,
// host globals (console, fetch, timers) stay Bun's, and `window`/`self` point at the test global.
import { Window } from "happy-dom";

if (typeof document === "undefined") {
  const win = new Window() as unknown as Record<string, unknown>;
  const g = globalThis as Record<string, unknown>;
  const essential = new Set([
    "addEventListener", "alert", "blur", "cancelAnimationFrame", "close", "confirm", "createPopup",
    "dispatchEvent", "document", "focus", "getComputedStyle", "history", "innerHeight", "innerWidth",
    "length", "localStorage", "location", "matchMedia", "moveBy", "moveTo", "name", "navigator", "open",
    "outerHeight", "outerWidth", "pageXOffset", "pageYOffset", "postMessage", "print", "prompt",
    "removeEventListener", "requestAnimationFrame", "resizeBy", "resizeTo", "screen", "screenLeft",
    "screenTop", "screenX", "screenY", "scroll", "scrollBy", "scrollLeft", "scrollTo", "scrollTop",
    "scrollX", "scrollY", "sessionStorage", "stop", "Window",
  ]);
  const isClassLike = (key: string) => key[0] === key[0]!.toUpperCase();
  const keys = new Set([...essential, ...Object.getOwnPropertyNames(win)]);
  for (const key of keys) {
    if (["window", "self", "top", "parent", "frames"].includes(key)) continue;
    if (key in g && !essential.has(key) && !isClassLike(key)) continue;
    try {
      Object.defineProperty(g, key, {
        get: () => win[key],
        set: (value: unknown) => { win[key] = value; },
        configurable: true,
      });
    } catch { /* an unconfigurable host global keeps its own value */ }
  }
  try { g.window = g; } catch { /* read-only host global */ }
  try { g.self = g; } catch { /* read-only host global */ }
  const doc = g.document as { defaultView?: unknown } | undefined;
  if (doc) {
    try { Object.defineProperty(doc, "defaultView", { get: () => g, configurable: true }); } catch { /* already set */ }
  }
}
