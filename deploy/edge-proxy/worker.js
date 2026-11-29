// Edge proxy: whilo.onerall.com/app/* -> UPSTREAM_ORIGIN/* (the /app prefix is stripped).
// The app expects root paths (/api/*, /pair, static /assets/*), so every request is
// rewritten before it leaves the Worker. WebSocket upgrades and SSE bodies pass through
// untouched: the response of fetch() is returned as-is, never buffered.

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

// Returns the upstream path for an /app-scoped URL, or null when the path is outside
// the /app boundary (the route pattern /app* can also match e.g. /apple).
export function stripAppPrefix(pathname) {
  if (pathname === "/app") return "/";
  if (pathname.startsWith("/app/")) return pathname.slice(4) || "/";
  return null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = stripAppPrefix(url.pathname);
    if (path === null) {
      return new Response("not found", { status: 404 });
    }

    const upstream = new URL(env.UPSTREAM_ORIGIN);
    upstream.pathname = path;
    upstream.search = url.search;

    const headers = new Headers(request.headers);
    for (const name of HOP_BY_HOP) headers.delete(name);
    // The app rebuilds its public origin from Host + X-Forwarded-Proto
    // (server/request-auth.ts requestOrigin/isSameOrigin): presenting the public
    // hostname keeps cookie-authenticated browser requests same-origin and makes
    // proxied requests session-gated instead of loopback-trusted.
    const publicHost = url.host;
    // UPSTREAM_HOST_HEADER overrides Host when the upstream routes by its own
    // hostname (e.g. a named tunnel); the app then reads X-Forwarded-Host instead.
    headers.set("host", env.UPSTREAM_HOST_HEADER || publicHost);
    headers.set("x-forwarded-proto", "https");
    headers.set("x-forwarded-host", publicHost);
    const clientIp = request.headers.get("cf-connecting-ip");
    if (clientIp) headers.set("x-forwarded-for", clientIp);

    // WebSocket upgrades need Connection/Upgrade intact; workerd proxies them natively.
    const upgrade = request.headers.get("upgrade");
    if (upgrade) {
      headers.set("connection", "Upgrade");
      headers.set("upgrade", upgrade);
    }

    return fetch(upstream.toString(), {
      method: request.method,
      headers,
      body: request.body,
      redirect: "manual",
    });
  },
};
