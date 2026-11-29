// The growth routes' wiring: admin-only, JSON-only writes, the saved-key requirement surfacing as needs_key, and the
// campaign fan-out reporting per variant. The Postiz side is the public-API stand-in; the MCP service is a stub.
import type { IncomingMessage, ServerResponse } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AppConfig } from "../config.ts";
import { createPostizGrowth } from "../postiz/growth.ts";
import type { Postiz } from "../postiz/service.ts";
import { FAKE_POSTIZ_KEY, startFakePostiz, type FakePostiz } from "../testing/fake-postiz.ts";
import type { RequestAuth } from "../request-auth.ts";
import { createPostizRoutes } from "./postiz.ts";
import { PASS, type RouteContext } from "./table.ts";

let fake: FakePostiz;
let cfg: Pick<AppConfig, "postiz">;

beforeAll(async () => {
  fake = await startFakePostiz();
  process.env.WHILO_POSTIZ_CLOUD_URL = fake.url;
});
afterAll(async () => {
  delete process.env.WHILO_POSTIZ_CLOUD_URL;
  await fake.close();
});

const ADMIN: RequestAuth = { kind: "loopback", scopes: ["admin", "client"] } as RequestAuth;
const CLIENT: RequestAuth = { kind: "session", via: "bearer", scopes: ["client"], session: { id: "s1", email: "a@b.c" } } as RequestAuth;

const postizStub = { status: () => ({}), disconnect: async () => ({ ok: true as const, status: {} }) } as unknown as Postiz;
const route = () => createPostizRoutes({ postiz: postizStub, growth: createPostizGrowth({ cfg: () => cfg, loopback: true }) });

type Reply = { status: number; body: any };
async function call(handler: ReturnType<typeof route>, init: { method?: string; path: string; auth?: RequestAuth; body?: unknown; headers?: Record<string, string> }): Promise<Reply> {
  const replies: Reply[] = [];
  const req = { headers: { "content-type": "application/json", ...(init.headers ?? {}) }, url: init.path } as IncomingMessage;
  const res = { setHeader() {}, once() {}, off() {}, writableEnded: false, headersSent: false } as unknown as ServerResponse;
  const out = await handler({
    req, res, url: new URL(init.path, "http://localhost"), path: init.path.split("?")[0], method: init.method ?? "GET",
    auth: init.auth ?? ADMIN,
    json: ((_res: ServerResponse, status: number, body: unknown) => { replies.push({ status, body }); }) as RouteContext["json"],
    readBody: (async () => init.body ?? null) as RouteContext["readBody"],
  } as RouteContext);
  expect(out).not.toBe(PASS);
  return replies[0];
}

describe("growth routes", () => {
  it("refuses non-admins and answers needs_key without a saved key", async () => {
    cfg = {};
    expect((await call(route(), { path: "/api/postiz/growth/channels", auth: CLIENT })).status).toBe(403);
    expect(await call(route(), { path: "/api/postiz/growth/channels" })).toMatchObject({ status: 409, body: { code: "needs_key" } });
  });

  it("lists channels, publishes a video post and reads posts + metrics", async () => {
    cfg = { postiz: { key: FAKE_POSTIZ_KEY } };
    const channels = await call(route(), { path: "/api/postiz/growth/channels" });
    expect(channels.status).toBe(200);
    expect(channels.body.channels.map((channel: { identifier: string }) => channel.identifier)).toContain("instagram");

    const mediaFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes(".mp4")) return new Response(new Uint8Array([1]), { headers: { "content-type": "video/mp4" } });
      return fetch(input, init);
    }) as typeof fetch;
    const growthWithMedia = createPostizRoutes({ postiz: postizStub, growth: createPostizGrowth({ cfg: () => cfg, loopback: true, fetch: mediaFetch }) });

    const published = await call(growthWithMedia, {
      method: "POST", path: "/api/postiz/growth/publish",
      body: { type: "now", items: [{ integrationId: "int_ig", caption: "hello", media: [{ url: "https://cdn.example.com/v.mp4" }] }] },
    });
    expect(published.status).toBe(200);
    expect(published.body.postIds).toHaveLength(1);

    const posts = await call(route(), { path: "/api/postiz/growth/posts?startDate=2020-01-01T00:00:00.000Z&endDate=2030-01-01T00:00:00.000Z" });
    expect(posts.status).toBe(200);
    expect(posts.body.posts.some((post: { content?: string }) => post.content === "hello")).toBe(true);

    const metrics = await call(route(), { path: `/api/postiz/growth/posts/${published.body.postIds[0]}/metrics?days=7` });
    expect(metrics.status).toBe(200);
    expect(metrics.body).toMatchObject({ likes: expect.any(Number), comments: expect.any(Number), shares: expect.any(Number) });
    expect(metrics.body.views).toBeGreaterThan(0);
  });

  it("validates publish and campaign bodies before touching Postiz", async () => {
    cfg = { postiz: { key: FAKE_POSTIZ_KEY } };
    const before = fake.apiCalls.length;
    expect((await call(route(), { method: "POST", path: "/api/postiz/growth/publish", body: { type: "now", items: [] } })).status).toBe(400);
    expect((await call(route(), { method: "POST", path: "/api/postiz/growth/publish", body: { type: "schedule", items: [{ integrationId: "i", media: [{ id: "m", path: "p" }] }] } })).status).toBe(400);
    expect((await call(route(), { method: "POST", path: "/api/postiz/growth/campaign", body: { integrationId: "i", variants: [] } })).status).toBe(400);
    expect((await call(route(), { method: "POST", path: "/api/postiz/growth/campaign", body: { integrationId: "i", variants: [{ key: "a", caption: "c" }] } })).status).toBe(400);
    expect(fake.apiCalls.length).toBe(before);
  });

  it("runs a campaign: one publish per variant, staggered, per-variant results", async () => {
    cfg = { postiz: { key: FAKE_POSTIZ_KEY } };
    const mediaFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes(".mp4")) return new Response(new Uint8Array([1]), { headers: { "content-type": "video/mp4" } });
      return fetch(input, init);
    }) as typeof fetch;
    const growthWithMedia = createPostizRoutes({ postiz: postizStub, growth: createPostizGrowth({ cfg: () => cfg, loopback: true, fetch: mediaFetch }) });
    const answer = await call(growthWithMedia, {
      method: "POST", path: "/api/postiz/growth/campaign",
      body: {
        integrationId: "int_ig", type: "schedule", startAt: "2026-11-10T10:00:00.000Z", spacingMinutes: 30, postType: "post",
        variants: [
          { key: "hook-a", caption: "A", media: { url: "https://cdn.example.com/a.mp4" }, hook: "question" },
          { key: "hook-b", caption: "B", media: { url: "https://cdn.example.com/b.mp4" }, format: "talking" },
          { key: "hook-c", caption: "C", media: { url: "https://cdn.example.com/c.mp4" }, cta: "link" },
        ],
      },
    });
    expect(answer.status).toBe(200);
    expect(answer.body.posts).toHaveLength(3);
    expect(answer.body.posts.every((post: { ok: boolean }) => post.ok)).toBe(true);
    expect(answer.body.posts.map((post: { key: string }) => post.key)).toEqual(["hook-a", "hook-b", "hook-c"]);
    const postCalls = fake.apiCalls.filter((entry) => entry.path === "/posts" && entry.method === "POST").slice(-3);
    const dates = postCalls.map((entry) => (entry.body as { date: string }).date);
    expect(dates).toEqual(["2026-11-10T10:00:00.000Z", "2026-11-10T10:30:00.000Z", "2026-11-10T11:00:00.000Z"]);
  });
});
