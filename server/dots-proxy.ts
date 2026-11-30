// Dots mode: this server can also serve the SolidJS Whilo web app (the openbot/auth-api
// Worker) so one origin shows Pets (this React app) or Dots (the upstream app).
//
// The upstream app is not subpath-aware — it owns root paths (/app, /assets/*, /v1/*,
// /v2/*, /api/browser/*) and calls its API same-origin — so once a browser is in Dots
// every request must reach the upstream, not just the document. A `whilo-surface=dots`
// cookie marks that session; explicit `?mode=pets` clears it and returns to this app.
//
// DOTS_UPSTREAM overrides the upstream origin (default https://api.whilo.onerall.com,
// the Worker behind whilo.onerall.com/app). Set it to "off" or an empty value to disable.
import { Readable } from "node:stream";
import type { IncomingMessage, ServerResponse } from "node:http";

export const DOTS_UPSTREAM_ENV = "DOTS_UPSTREAM";
export const DOTS_UPSTREAM_DEFAULT = "https://api.whilo.onerall.com";
export const DOTS_COOKIE = "whilo-surface";
const DOTS_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

/** The upstream origin for Dots, or null when the proxy is disabled. */
export function dotsUpstream(env: NodeJS.ProcessEnv = process.env): string | null {
  const raw = (env[DOTS_UPSTREAM_ENV] ?? DOTS_UPSTREAM_DEFAULT).trim();
  if (!raw || raw === "0" || raw.toLowerCase() === "off") return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

function cookieValue(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return undefined;
}

export type DotsSurface = "dots" | "pets" | null;

/**
 * Which surface a request belongs to. An explicit `?mode=` wins over the sticky cookie:
 * `mode=pets` always returns to this app (and clears the cookie), `mode=dots` enters Dots.
 */
export function dotsSurface(url: URL, cookieHeader: string | undefined): DotsSurface {
  const mode = url.searchParams.get("mode");
  if (mode === "pets") return "pets";
  if (mode === "dots") return "dots";
  return cookieValue(cookieHeader, DOTS_COOKIE) === "dots" ? "dots" : null;
}

/** `/dots` and `/app/dots` are this server's Dots entry paths regardless of cookie or param. */
export function isDotsPath(pathname: string): boolean {
  return pathname === "/dots" || pathname.startsWith("/dots/") || pathname === "/app/dots" || pathname.startsWith("/app/dots/");
}

/**
 * The path the upstream sees. `/dots*` and `/app/dots*` collapse onto the app's only
 * route (`/app` keeps its query); a Dots session's "/" is the app, not the marketing page.
 * Everything else passes through unchanged so /assets, /v1, /v2 and /api/browser reach
 * the upstream routes that serve them.
 */
export function dotsUpstreamPath(pathname: string, surface: DotsSurface): string {
  if (pathname === "/dots" || pathname === "/app/dots") return "/app";
  if (pathname.startsWith("/dots/") || pathname.startsWith("/app/dots/")) return "/app";
  if (surface === "dots" && pathname === "/") return "/app";
  return pathname;
}

function requestIsSecure(req: IncomingMessage): boolean {
  const forwarded = req.headers["x-forwarded-proto"];
  if (typeof forwarded === "string" && forwarded.split(",")[0].trim() === "https") return true;
  const host = String(req.headers.host ?? "");
  return !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host);
}

function dotsCookie(req: IncomingMessage, maxAge: number): string {
  const parts = [`${DOTS_COOKIE}=dots`, "Path=/", "SameSite=Lax"];
  if (maxAge > 0) parts.push(`Max-Age=${maxAge}`);
  else parts.push("Max-Age=0");
  if (requestIsSecure(req)) parts.push("Secure");
  return parts.join("; ");
}

/** Expires the Dots cookie; sent on responses that return the browser to the Pets app. */
export function clearDotsCookie(req: IncomingMessage): string {
  return `${DOTS_COOKIE}=; Path=/; SameSite=Lax; Max-Age=0` + (requestIsSecure(req) ? "; Secure" : "");
}

function setCookieValues(headers: Headers): string[] {
  const getter = (headers as Headers & { getSetCookie?: () => string[] }).getSetCookie;
  if (typeof getter === "function") return getter.call(headers);
  const single = headers.get("set-cookie");
  return single ? [single] : [];
}

/** Upstream cookies must bind to this host: a Domain attribute for the upstream origin is rejected here. */
function localSetCookie(value: string): string {
  return value.replace(/;\s*Domain=[^;]+/gi, "");
}

/**
 * Reverse-proxies one request to the Dots upstream. Assets, API calls and non-HTML responses
 * stream both ways untouched; the dots document (a text/html GET) is buffered so the router's
 * boot path can be rewritten to `/app` before the app reads `location.pathname`.
 */
export async function proxyDotsRequest(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  surface: DotsSurface,
): Promise<void> {
  const upstream = dotsUpstream();
  if (!upstream) {
    res.writeHead(503, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "Dots mode is not configured on this server." }));
    return;
  }
  const target = new URL(upstream);
  target.pathname = dotsUpstreamPath(url.pathname, surface);
  target.search = url.search;

  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    const lower = name.toLowerCase();
    if (HOP_BY_HOP.has(lower) || lower === "host" || lower === "content-length" || value === undefined) continue;
    headers.set(name, Array.isArray(value) ? value.join(", ") : value);
  }
  headers.set("host", target.host);
  const publicHost = String(req.headers.host ?? "");
  if (publicHost) headers.set("x-forwarded-host", publicHost);
  headers.set("x-forwarded-proto", requestIsSecure(req) ? "https" : "http");
  // The upstream rebuilds its public origin from Origin/Referer for auth and RPC calls.
  const origin = headers.get("origin");
  if (origin) headers.set("origin", upstream);
  const referer = headers.get("referer");
  if (referer) {
    try {
      const ref = new URL(referer);
      ref.protocol = target.protocol;
      ref.host = target.host;
      headers.set("referer", ref.toString());
    } catch {
      headers.delete("referer");
    }
  }

  const method = req.method ?? "GET";
  const hasBody = method !== "GET" && method !== "HEAD";
  const abort = new AbortController();
  const onClose = () => abort.abort();
  res.on("close", onClose);

  let upstreamRes: Response;
  try {
    upstreamRes = await fetch(target.toString(), {
      method,
      headers,
      body: hasBody ? (req as unknown as RequestInit["body"]) : undefined,
      // Node's fetch requires duplex for a streamed request body.
      ...(hasBody ? { duplex: "half" as const } : {}),
      redirect: "manual",
      signal: abort.signal,
    });
  } catch (error) {
    res.off("close", onClose);
    if (!res.headersSent) {
      res.writeHead(502, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "Dots upstream is unreachable.", detail: String(error).slice(0, 200) }));
    } else {
      res.destroy();
    }
    return;
  }

  const outHeaders: Record<string, string | string[]> = {};
  const setCookies: string[] = [];
  for (const [name, value] of upstreamRes.headers.entries()) {
    const lower = name.toLowerCase();
    if (HOP_BY_HOP.has(lower) || lower === "set-cookie" || lower === "content-length" || lower === "content-encoding") continue;
    outHeaders[lower] = value;
  }
  for (const cookie of setCookieValues(upstreamRes.headers)) setCookies.push(localSetCookie(cookie));
  // Every Dots response refreshes the surface cookie so assets and API calls keep proxying.
  setCookies.push(dotsCookie(req, DOTS_COOKIE_MAX_AGE));
  if (setCookies.length) outHeaders["set-cookie"] = setCookies;
  // Redirects must stay on this origin or the browser leaves the proxied surface.
  const location = outHeaders["location"];
  if (typeof location === "string" && publicHost && location.startsWith(upstream)) {
    outHeaders["location"] = `${requestIsSecure(req) ? "https" : "http"}://${publicHost}${location.slice(upstream.length)}`;
  }

  // The upstream app is not subpath-aware: its router reads location.pathname, so a document
  // served for /dots (or a dots session's "/") would boot on a path it does not know and show
  // "Page not found". Rewriting the path before the bundle runs keeps the address bar honest —
  // /app is the app's real route on this origin too, since every dots-session request proxies.
  const contentType = outHeaders["content-type"];
  if (method === "GET" && typeof contentType === "string" && contentType.includes("text/html") && upstreamRes.body) {
    let html: string;
    try {
      html = dotsDocumentHtml(await upstreamRes.text());
    } catch (error) {
      res.off("close", onClose);
      if (!res.headersSent) {
        res.writeHead(502, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "Dots upstream is unreachable.", detail: String(error).slice(0, 200) }));
      } else {
        res.destroy();
      }
      return;
    }
    outHeaders["content-length"] = String(Buffer.byteLength(html));
    res.writeHead(upstreamRes.status, outHeaders);
    res.off("close", onClose);
    res.end(html);
    return;
  }

  res.writeHead(upstreamRes.status, outHeaders);
  if (!upstreamRes.body) {
    res.off("close", onClose);
    res.end();
    return;
  }
  const stream = Readable.fromWeb(upstreamRes.body as import("node:stream/web").ReadableStream);
  stream.on("error", () => res.destroy());
  stream.on("end", () => res.off("close", onClose));
  stream.pipe(res);
}

/**
 * Document GETs carrying `?mode=dots` on a non-Dots path get a canonical `/dots` URL so
 * the proxied app and its root-relative assets resolve under the surface cookie.
 */
export function dotsRedirect(url: URL, method: string, accept: string | undefined): string | null {
  if (method !== "GET" && method !== "HEAD") return null;
  if (url.searchParams.get("mode") !== "dots") return null;
  if (url.pathname.startsWith("/api/") || isDotsPath(url.pathname)) return null;
  if (!accept?.includes("text/html")) return null;
  // Asset-looking paths (a dot in the last segment) are not documents.
  const last = url.pathname.split("/").pop() ?? "";
  if (last.includes(".")) return null;
  return `/dots${url.search}`;
}

/**
 * The boot script injected into the proxied dots document: it moves the browser's location to the
 * app's real route before the bundle reads `location.pathname`, keeping the query and hash.
 */
const DOTS_APP_PATH_SCRIPT = `<script>history.replaceState(null,"","/app"+location.search+location.hash)</script>`;

/**
 * Inserts the boot-path rewrite into an HTML document: right after the `<head>` opening tag when
 * there is one, before `</head>` otherwise, and at the top of the document as a last resort so the
 * rewrite still runs before the app bundle.
 */
export function dotsDocumentHtml(html: string): string {
  const open = /<head[^>]*>/i.exec(html);
  if (open) return html.slice(0, open.index + open[0].length) + DOTS_APP_PATH_SCRIPT + html.slice(open.index + open[0].length);
  const close = /<\/head>/i.exec(html);
  if (close) return html.slice(0, close.index) + DOTS_APP_PATH_SCRIPT + html.slice(close.index);
  return DOTS_APP_PATH_SCRIPT + html;
}

/**
 * Document GETs on "/" carrying `?mode=pets` get the canonical `/pets` entry so the Pets surface
 * has one clean URL; the SPA fallback serves the same bundle under it.
 */
export function petsEntryRedirect(url: URL, method: string, accept: string | undefined): string | null {
  if (method !== "GET" && method !== "HEAD") return null;
  if (url.searchParams.get("mode") !== "pets") return null;
  if (url.pathname !== "/") return null;
  if (!accept?.includes("text/html")) return null;
  return `/pets${url.search}`;
}
