import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker, { stripAppPrefix } from "./worker.js";

const ENV = { UPSTREAM_ORIGIN: "https://c-abc123.openmausbot.com" };

let calls;
let realFetch;

function installFetch(handler) {
  calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return handler ? handler(url, init) : new Response("upstream-ok", { status: 200 });
  };
}

function req(path, { method = "GET", headers = {}, body } = {}) {
  return new Request(`https://whilo.onerall.com${path}`, { method, headers, body });
}

beforeEach(() => {
  realFetch = globalThis.fetch;
  installFetch();
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

test("stripAppPrefix maps /app paths to root paths", () => {
  assert.equal(stripAppPrefix("/app"), "/");
  assert.equal(stripAppPrefix("/app/"), "/");
  assert.equal(stripAppPrefix("/app/api/health"), "/api/health");
  assert.equal(stripAppPrefix("/app/api/bots/1/browser/stream"), "/api/bots/1/browser/stream");
  assert.equal(stripAppPrefix("/app/assets/index-abc.js"), "/assets/index-abc.js");
  assert.equal(stripAppPrefix("/app/pair"), "/pair");
  assert.equal(stripAppPrefix("/apple"), null);
  assert.equal(stripAppPrefix("/application"), null);
  assert.equal(stripAppPrefix("/api/health"), null);
});

test("GET /app proxies to upstream root and preserves query", async () => {
  const res = await worker.fetch(req("/app?x=1&y=2"), ENV);
  assert.equal(res.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://c-abc123.openmausbot.com/?x=1&y=2");
  assert.equal(calls[0].init.method, "GET");
});

test("/app/api/* keeps the /api prefix after stripping", async () => {
  await worker.fetch(req("/app/api/health"), ENV);
  assert.equal(calls[0].url, "https://c-abc123.openmausbot.com/api/health");
});

test("path outside /app boundary is not proxied", async () => {
  const res = await worker.fetch(req("/apple"), ENV);
  assert.equal(res.status, 404);
  assert.equal(calls.length, 0);
});

test("forwards public host identity headers", async () => {
  await worker.fetch(req("/app/", { headers: { "cf-connecting-ip": "203.0.113.9" } }), ENV);
  const { headers } = calls[0].init;
  assert.equal(headers.get("host"), "whilo.onerall.com");
  assert.equal(headers.get("x-forwarded-proto"), "https");
  assert.equal(headers.get("x-forwarded-host"), "whilo.onerall.com");
  assert.equal(headers.get("x-forwarded-for"), "203.0.113.9");
});

test("strips hop-by-hop headers but keeps end-to-end ones", async () => {
  await worker.fetch(
    req("/app/api/bots", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: "whilo_sess_abc=xyz",
        "transfer-encoding": "chunked",
        connection: "keep-alive",
        "keep-alive": "timeout=5",
      },
      body: JSON.stringify({ a: 1 }),
    }),
    ENV,
  );
  const { headers, method, body } = calls[0].init;
  assert.equal(method, "POST");
  assert.equal(headers.get("content-type"), "application/json");
  assert.equal(headers.get("cookie"), "whilo_sess_abc=xyz");
  assert.equal(headers.get("transfer-encoding"), null);
  assert.equal(headers.get("connection"), null);
  assert.equal(headers.get("keep-alive"), null);
  assert.ok(body);
});

test("WebSocket upgrade headers survive the hop-by-hop strip", async () => {
  // Node's Response rejects status 101; the assertion is on the forwarded request headers.
  installFetch(() => new Response(null, { status: 200 }));
  await worker.fetch(
    req("/app/api/bots/b1/browser/stream", {
      headers: { upgrade: "websocket", connection: "Upgrade", "sec-websocket-key": "k", "sec-websocket-version": "13" },
    }),
    ENV,
  );
  const { headers } = calls[0].init;
  assert.equal(headers.get("upgrade"), "websocket");
  assert.equal(headers.get("connection"), "Upgrade");
  assert.equal(headers.get("sec-websocket-key"), "k");
});

test("SSE response body streams through unbuffered", async () => {
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("data: one\n\n"));
      controller.enqueue(new TextEncoder().encode("data: two\n\n"));
      controller.close();
    },
  });
  installFetch(() => new Response(stream, { status: 200, headers: { "content-type": "text/event-stream" } }));
  const res = await worker.fetch(req("/app/api/events"), ENV);
  assert.equal(res.headers.get("content-type"), "text/event-stream");
  assert.equal(await res.text(), "data: one\n\ndata: two\n\n");
});

test("upstream redirect status and Location pass through", async () => {
  installFetch(() => new Response(null, { status: 302, headers: { location: "https://whilo.onerall.com/pair" } }));
  const res = await worker.fetch(req("/app/pair"), ENV);
  assert.equal(res.status, 302);
  assert.equal(res.headers.get("location"), "https://whilo.onerall.com/pair");
  assert.equal(calls[0].url, "https://c-abc123.openmausbot.com/pair");
});

test("UPSTREAM_ORIGIN with trailing slash still resolves", async () => {
  await worker.fetch(req("/app/api/health"), { UPSTREAM_ORIGIN: "https://c-abc123.openmausbot.com/" });
  assert.equal(calls[0].url, "https://c-abc123.openmausbot.com/api/health");
});
