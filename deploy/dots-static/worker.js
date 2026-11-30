const HTML_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://api.whilo.onerall.com",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const BOOT_PREVIEW = `<script>try{history.replaceState(null,"","/app-preview"+location.search+location.hash)}catch{}</script>`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const isDocPath =
      path === "/" ||
      path === "/app-preview" ||
      path === "/app-preview/" ||
      path === "/app/dots" ||
      path.startsWith("/app/dots/");
    if (isDocPath) {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response("method not allowed", { status: 405 });
      }
      const docUrl = new URL("/preview.html", url.origin);
      const asset = await env.ASSETS.fetch(new Request(docUrl, request));
      if (!asset.ok) return asset;
      if (request.method === "HEAD") {
        const headers = new Headers(asset.headers);
        headers.set("content-type", "text/html; charset=utf-8");
        headers.set("cache-control", "no-store");
        headers.set("content-security-policy", HTML_CSP);
        return new Response(null, { status: 200, headers });
      }
      let html = await asset.text();
      if (path === "/app/dots" || path.startsWith("/app/dots/")) {
        html = html.replace("<head>", `<head>${BOOT_PREVIEW}`);
      }
      const headers = new Headers();
      headers.set("content-type", "text/html; charset=utf-8");
      headers.set("cache-control", "no-store");
      headers.set("content-security-policy", HTML_CSP);
      headers.set("x-content-type-options", "nosniff");
      headers.set("x-whilo-edge", "dots-static");
      return new Response(html, { status: 200, headers });
    }
    return env.ASSETS.fetch(request);
  },
};
