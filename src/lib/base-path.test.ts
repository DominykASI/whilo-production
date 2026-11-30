import { describe, expect, it } from "vitest";

import { BASE_PATH, publicPath, routePath, withBase } from "./base-path";

describe("withBase", () => {
  it("prefixes absolute paths under a mount", () => {
    expect(withBase("/api/bots", "/app/")).toBe("/app/api/bots");
    expect(withBase("/", "/app/")).toBe("/app/");
    expect(withBase("/api/x?y=1", "/app")).toBe("/app/api/x?y=1");
  });

  it("leaves the root mount untouched", () => {
    expect(withBase("/api/bots", "/")).toBe("/api/bots");
    expect(withBase("/", "/")).toBe("/");
  });

  it("passes through URLs and already-prefixed paths", () => {
    expect(withBase("https://example.com/api", "/app/")).toBe("https://example.com/api");
    expect(withBase("//cdn.example.com/x", "/app/")).toBe("//cdn.example.com/x");
    expect(withBase("blob:abc", "/app/")).toBe("blob:abc");
    expect(withBase("/app/api/bots", "/app/")).toBe("/app/api/bots");
    expect(withBase("/app", "/app/")).toBe("/app");
  });
});

describe("routePath", () => {
  it("strips the mount for the router", () => {
    expect(routePath("/app/pair", "/app/")).toBe("/pair");
    expect(routePath("/app", "/app/")).toBe("/");
    expect(routePath("/app/", "/app/")).toBe("/");
    expect(routePath("/app/home", "/app/")).toBe("/home");
  });

  it("passes paths outside the mount and the root mount through", () => {
    expect(routePath("/pair", "/app/")).toBe("/pair");
    expect(routePath("/application/x", "/app/")).toBe("/application/x");
    expect(routePath("/pair", "/")).toBe("/pair");
  });

  it("strips the pass-through /app mount even when the build base is root", () => {
    // The edge proxy forwards /app/* unstripped and the image builds with base "/",
    // so the mount is only visible in the path itself.
    expect(routePath("/app/pair", "/")).toBe("/pair");
    expect(routePath("/app", "/")).toBe("/");
    expect(routePath("/app/pets", "/")).toBe("/pets");
    expect(routePath("/app-preview", "/")).toBe("/app-preview");
    expect(routePath("/application/x", "/")).toBe("/application/x");
  });
});

describe("publicPath", () => {
  it("prefixes browser-facing paths under the mount", () => {
    expect(publicPath("/", "/app")).toBe("/app/");
    expect(publicPath("/pair", "/app")).toBe("/app/pair");
    expect(publicPath("/app/pair", "/app")).toBe("/app/pair");
    expect(publicPath("/", "")).toBe("/");
    expect(publicPath("/pair", "")).toBe("/pair");
  });
});

describe("build-time base", () => {
  it("is the vite base, normalized with a trailing slash", () => {
    // Vitest builds with the default base "/"; a VITE_BASE_PATH=/app build reports "/app/".
    expect(BASE_PATH === "/" || (BASE_PATH.startsWith("/") && BASE_PATH.endsWith("/"))).toBe(true);
  });
});
