import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AppConfig } from "../config.ts";
import { FAKE_POSTIZ_KEY, startFakePostiz, type FakePostiz } from "../testing/fake-postiz.ts";
import { createPostizGrowth, growthApiBase, mediaUrlAllowed } from "./growth.ts";

let fake: FakePostiz;

beforeAll(async () => {
  fake = await startFakePostiz();
  process.env.WHILO_POSTIZ_CLOUD_URL = fake.url;
});
afterAll(async () => {
  delete process.env.WHILO_POSTIZ_CLOUD_URL;
  await fake.close();
});

const growth = (postiz?: { key?: string; url?: string }, fetchImpl?: typeof fetch) =>
  createPostizGrowth({ cfg: () => ({ postiz }) as Pick<AppConfig, "postiz">, loopback: true, fetch: fetchImpl });

describe("growthApiBase and mediaUrlAllowed", () => {
  it("maps Cloud and self-hosted addresses to their public API bases", () => {
    expect(growthApiBase("https://api.postiz.com")).toBe("https://api.postiz.com/public/v1");
    expect(growthApiBase("https://postiz.example.com")).toBe("https://postiz.example.com/api/public/v1");
    expect(growthApiBase("https://postiz.example.com/some/path")).toBe("https://postiz.example.com/some/path/api/public/v1");
  });

  it("allows https media anywhere and http only on this computer", () => {
    expect(mediaUrlAllowed("https://cdn.example.com/v.mp4", false)).toBe(true);
    expect(mediaUrlAllowed("http://cdn.example.com/v.mp4", true)).toBe(false);
    expect(mediaUrlAllowed("http://127.0.0.1:9000/v.mp4", true)).toBe(true);
    expect(mediaUrlAllowed("https://user:pw@cdn.example.com/v.mp4", true)).toBe(false);
    expect(mediaUrlAllowed("not a url", true)).toBe(false);
  });
});

describe("the saved key", () => {
  it("refuses growth calls without one, in plain words", async () => {
    const service = growth();
    expect(service.ready()).toMatchObject({ ok: false, status: 409, code: "needs_key" });
    expect(await service.channels()).toMatchObject({ ok: false, code: "needs_key" });
  });

  it("sends the key itself, never a Bearer wrapper, to the saved address only", async () => {
    const service = growth({ key: FAKE_POSTIZ_KEY });
    const channels = await service.channels();
    expect(channels).toMatchObject({ ok: true });
    if (channels.ok) {
      expect(channels.value.map((channel) => channel.identifier)).toEqual(["instagram", "instagram-standalone", "tiktok", "x"]);
    }
    expect(fake.apiCalls.at(-1)).toMatchObject({ method: "GET", path: "/integrations", authorization: FAKE_POSTIZ_KEY });
    expect(fake.apiCalls.at(-1)!.authorization).not.toContain("Bearer");
  });

  it("maps a revoked key to key_refused and an API outage to rate_limited or unreachable", async () => {
    fake.revoke(FAKE_POSTIZ_KEY);
    try {
      expect(await growth({ key: FAKE_POSTIZ_KEY }).channels()).toMatchObject({ ok: false, code: "key_refused" });
    } finally {
      fake.grant(FAKE_POSTIZ_KEY);
    }
    fake.options.apiStatus = 500;
    try {
      expect(await growth({ key: FAKE_POSTIZ_KEY }).channels()).toMatchObject({ ok: false, code: "rejected" });
    } finally {
      fake.options.apiStatus = undefined;
    }
    fake.options.apiStatus = 429;
    try {
      expect(await growth({ key: FAKE_POSTIZ_KEY }).channels()).toMatchObject({ ok: false, code: "rate_limited", status: 429 });
    } finally {
      fake.options.apiStatus = undefined;
    }
  });
});

describe("publish", () => {
  const mediaFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes(".mp4")) return new Response(new Uint8Array([0, 1, 2, 3]), { headers: { "content-type": "video/mp4" } });
    if (url.endsWith(".jpg")) return new Response(new Uint8Array([0]), { headers: { "content-type": "image/jpeg" } });
    return fetch(url, init);
  }) as typeof fetch;

  it("uploads url media, then posts the batch with provider settings", async () => {
    const service = growth({ key: FAKE_POSTIZ_KEY }, mediaFetch);
    const result = await service.publish({
      type: "schedule",
      date: "2026-11-10T12:00:00.000Z",
      items: [
        { integrationId: "int_ig", caption: "variant A", media: [{ url: "https://cdn.example.com/a.mp4" }] },
        { integrationId: "int_x", caption: "variant B", media: [{ url: "https://cdn.example.com/b.mp4" }] },
        { integrationId: "int_tt", caption: "variant C", media: [{ id: "pre", path: "https://uploads.postiz.com/pre.mp4" }] },
      ],
    });
    expect(result).toMatchObject({ ok: true });
    if (!result.ok) return;
    expect(result.value.postIds).toHaveLength(3);
    const uploadCalls = fake.apiCalls.filter((call) => call.path === "/upload");
    expect(uploadCalls).toHaveLength(2);
    const postCall = fake.apiCalls.find((call) => call.path === "/posts" && call.method === "POST");
    expect(postCall?.body).toMatchObject({ type: "schedule", date: "2026-11-10T12:00:00.000Z" });
    const posts = (postCall?.body as { posts: Array<{ settings: { __type: string; post_type?: string }; value: Array<{ image: Array<{ id: string }> }> }> }).posts;
    expect(posts.map((post) => post.settings.__type)).toEqual(["instagram", "x", "tiktok"]);
    expect(posts[0].settings.post_type).toBe("post");
    expect(posts[0].value[0].image[0].id).toMatch(/^upl_/u);
    expect(posts[2].value[0].image[0].id).toBe("pre");
  });

  it("refuses a media url that is not http(s) media before touching Postiz", async () => {
    const service = growth({ key: FAKE_POSTIZ_KEY }, mediaFetch);
    const result = await service.publish({ type: "now", items: [{ integrationId: "int_ig", media: [{ url: "ftp://x/v.mp4" }] }] });
    expect(result).toMatchObject({ ok: false, code: "address" });
  });

  it("refuses a non-video media type", async () => {
    const service = growth({ key: FAKE_POSTIZ_KEY }, mediaFetch);
    const result = await service.uploadMedia("https://cdn.example.com/pic.jpg");
    expect(result).toMatchObject({ ok: false, code: "rejected" });
  });
});

describe("posts and metrics", () => {
  it("lists posts in the window and reads normalized analytics", async () => {
    const service = growth({ key: FAKE_POSTIZ_KEY });
    await service.publish({ type: "now", items: [{ integrationId: "int_ig", caption: "live", media: [{ id: "m", path: "p" }] }] });
    const posts = await service.posts({ startDate: "2020-01-01T00:00:00.000Z", endDate: "2030-01-01T00:00:00.000Z" });
    expect(posts).toMatchObject({ ok: true });
    if (!posts.ok) return;
    const mine = posts.value.find((post) => post.content === "live");
    expect(mine).toMatchObject({ state: "PUBLISHED" });
    const metrics = await service.metrics(mine!.id, 7);
    expect(metrics).toMatchObject({ ok: true });
    if (metrics.ok) {
      expect(metrics.value.views).toBeGreaterThan(0);
      expect(metrics.value.likes).toBeGreaterThan(0);
      expect(metrics.value.raw.views).toBeDefined();
    }
    expect(await service.metrics("bad id!", 7)).toMatchObject({ ok: false, code: "rejected" });
    expect(await service.posts({ startDate: "not a date" })).toMatchObject({ ok: false, code: "rejected" });
  });
});
