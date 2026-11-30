import { describe, expect, it } from "vitest";

import {
  DOTS_COOKIE,
  DOTS_UPSTREAM_DEFAULT,
  dotsDocumentHtml,
  dotsRedirect,
  dotsSurface,
  dotsUpstream,
  dotsUpstreamPath,
  isDotsPath,
  petsEntryRedirect,
} from "./dots-proxy.ts";

const url = (path: string) => new URL(`https://whilo.example.com${path}`);
const dotsCookie = `${DOTS_COOKIE}=dots`;

describe("dotsUpstream", () => {
  it("defaults to the live SolidJS app origin", () => {
    expect(dotsUpstream({})).toBe(DOTS_UPSTREAM_DEFAULT);
  });

  it("honors DOTS_UPSTREAM and treats off/empty as disabled", () => {
    expect(dotsUpstream({ DOTS_UPSTREAM: "https://dots.example.com/" })).toBe("https://dots.example.com");
    expect(dotsUpstream({ DOTS_UPSTREAM: "off" })).toBeNull();
    expect(dotsUpstream({ DOTS_UPSTREAM: "" })).toBeNull();
    expect(dotsUpstream({ DOTS_UPSTREAM: "not a url" })).toBeNull();
  });
});

describe("dotsSurface", () => {
  it("explicit mode wins over the cookie in both directions", () => {
    expect(dotsSurface(url("/?mode=dots"), undefined)).toBe("dots");
    expect(dotsSurface(url("/?mode=pets"), dotsCookie)).toBe("pets");
    expect(dotsSurface(url("/"), dotsCookie)).toBe("dots");
    expect(dotsSurface(url("/"), "other=1")).toBeNull();
    expect(dotsSurface(url("/"), undefined)).toBeNull();
  });
});

describe("isDotsPath / dotsUpstreamPath", () => {
  it("recognizes the dots entry paths", () => {
    expect(isDotsPath("/dots")).toBe(true);
    expect(isDotsPath("/dots/")).toBe(true);
    expect(isDotsPath("/app/dots")).toBe(true);
    expect(isDotsPath("/")).toBe(false);
    expect(isDotsPath("/dotsmith")).toBe(false);
  });

  it("maps dots entry paths onto the upstream /app route and keeps the query", () => {
    expect(dotsUpstreamPath("/dots", "dots")).toBe("/app");
    expect(dotsUpstreamPath("/app/dots", null)).toBe("/app");
    expect(dotsUpstreamPath("/dots/anything", "dots")).toBe("/app");
  });

  it("maps a dots session's root to the app but passes assets and API paths through", () => {
    expect(dotsUpstreamPath("/", "dots")).toBe("/app");
    expect(dotsUpstreamPath("/", "pets")).toBe("/");
    expect(dotsUpstreamPath("/assets/index.js", "dots")).toBe("/assets/index.js");
    expect(dotsUpstreamPath("/v1/auth/email/start", "dots")).toBe("/v1/auth/email/start");
    expect(dotsUpstreamPath("/api/browser/v2/remote/hosts", "dots")).toBe("/api/browser/v2/remote/hosts");
  });
});

describe("dotsRedirect", () => {
  const html = "text/html,application/xhtml+xml";

  it("redirects document requests carrying ?mode=dots to the canonical /dots path", () => {
    expect(dotsRedirect(url("/?mode=dots&x=1"), "GET", html)).toBe("/dots?mode=dots&x=1");
    expect(dotsRedirect(url("/settings?mode=dots"), "GET", html)).toBe("/dots?mode=dots");
  });

  it("does not redirect API calls, asset paths, non-documents or dots paths", () => {
    expect(dotsRedirect(url("/api/x?mode=dots"), "GET", html)).toBeNull();
    expect(dotsRedirect(url("/assets/app.js?mode=dots"), "GET", html)).toBeNull();
    expect(dotsRedirect(url("/?mode=dots"), "GET", "application/json")).toBeNull();
    expect(dotsRedirect(url("/?mode=dots"), "POST", html)).toBeNull();
    expect(dotsRedirect(url("/dots?mode=dots"), "GET", html)).toBeNull();
    expect(dotsRedirect(url("/?mode=pets"), "GET", html)).toBeNull();
  });
});

describe("dotsDocumentHtml", () => {
  const script = /history\.replaceState\(null,"","\/app"\+location\.search\+location\.hash\)/;

  it("injects the boot-path rewrite right after the head opening tag", () => {
    const out = dotsDocumentHtml(`<!doctype html><html><head><title>t</title></head><body></body></html>`);
    expect(out).toContain(`<head><script>history.replaceState(null,"","/app"+location.search+location.hash)</script><title>`);
    expect(script.test(out)).toBe(true);
  });

  it("handles head attributes and case, falls back to before </head>, then to the top", () => {
    expect(dotsDocumentHtml(`<HEAD data-x="1"></HEAD>`)).toContain(`<HEAD data-x="1"><script>`);
    const noOpen = dotsDocumentHtml(`<html><body></body></head></html>`);
    expect(noOpen.indexOf("</script>")).toBeLessThan(noOpen.indexOf("</head>"));
    const bare = dotsDocumentHtml(`<html><body>app</body></html>`);
    expect(bare.startsWith("<script>")).toBe(true);
  });
});

describe("petsEntryRedirect", () => {
  const html = "text/html,application/xhtml+xml";

  it("redirects a document GET on / with ?mode=pets to the canonical /pets entry", () => {
    expect(petsEntryRedirect(url("/?mode=pets&x=1"), "GET", html)).toBe("/pets?mode=pets&x=1");
  });

  it("leaves other paths, modes, methods and non-documents alone", () => {
    expect(petsEntryRedirect(url("/pets?mode=pets"), "GET", html)).toBeNull();
    expect(petsEntryRedirect(url("/settings?mode=pets"), "GET", html)).toBeNull();
    expect(petsEntryRedirect(url("/?mode=dots"), "GET", html)).toBeNull();
    expect(petsEntryRedirect(url("/?mode=pets"), "POST", html)).toBeNull();
    expect(petsEntryRedirect(url("/?mode=pets"), "GET", "application/json")).toBeNull();
    expect(petsEntryRedirect(url("/"), "GET", html)).toBeNull();
  });
});
