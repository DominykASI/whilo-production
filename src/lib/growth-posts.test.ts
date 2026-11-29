import { describe, expect, it } from "vitest";

import {
  baselineViews, buildCreatePostRequest, campaignRequest, campaignSchedule, campaignVerdicts, engagementRate,
  isInstagramChannel, isVideoChannel, metricViews, parseAnalytics, parseChannels, parsePosts, parseUpload,
  postizPostEntry, providerSettings, verdictForMetrics, type GrowthMetrics,
} from "./growth-posts";

const metrics = (over: Partial<GrowthMetrics> = {}): GrowthMetrics => ({ likes: 0, comments: 0, shares: 0, raw: {}, ...over });

describe("parseChannels", () => {
  it("keeps typed channels and drops malformed entries", () => {
    const channels = parseChannels([
      { id: "i1", identifier: "instagram", name: "Whilo", profile: "whilo", picture: "https://x/p.png", disabled: false },
      { id: "i2", identifier: "instagram-standalone", name: "SA" },
      { identifier: "x" },
      "nope",
      { id: "i3", identifier: "tiktok", disabled: true },
    ]);
    expect(channels).toHaveLength(3);
    expect(channels[0]).toMatchObject({ id: "i1", identifier: "instagram", profile: "whilo" });
    expect(channels[2]).toMatchObject({ id: "i3", disabled: true });
    expect(isInstagramChannel(channels[0])).toBe(true);
    expect(isInstagramChannel(channels[1])).toBe(true);
    expect(isVideoChannel(channels[2])).toBe(true);
    expect(isVideoChannel({ identifier: "linkedin" })).toBe(false);
  });

  it("returns [] for a non-array", () => {
    expect(parseChannels({ integrations: [] })).toEqual([]);
    expect(parseChannels(null)).toEqual([]);
  });
});

describe("parsePosts", () => {
  it("reads the {posts:[…]} envelope and a bare array", () => {
    const wrapped = parsePosts({ posts: [{ id: "p1", state: "PUBLISHED", releaseURL: "https://ig/p/1", integration: { providerIdentifier: "instagram", name: "Whilo" } }] });
    const bare = parsePosts([{ id: "p2", state: "ERROR", error: "rejected", publishDate: "2026-11-01T00:00:00Z" }]);
    expect(wrapped[0]).toMatchObject({ id: "p1", state: "PUBLISHED", releaseURL: "https://ig/p/1" });
    expect(wrapped[0].integration?.providerIdentifier).toBe("instagram");
    expect(bare[0]).toMatchObject({ id: "p2", state: "ERROR", error: "rejected", publishDate: "2026-11-01T00:00:00Z" });
    expect(parsePosts({})).toEqual([]);
  });
});

describe("parseAnalytics", () => {
  it("flattens labels to latest totals and derives views/engagement", () => {
    const parsed = parseAnalytics([
      { label: "Views", data: [{ total: "100", date: "2026-11-01" }, { total: "240", date: "2026-11-02" }] },
      { label: "Likes", data: [{ total: "30", date: "2026-11-02" }] },
      { label: "Comments", data: [{ total: "4", date: "2026-11-02" }] },
      { label: "Shares", data: [{ total: "6", date: "2026-11-02" }] },
      { label: "Reach", data: [{ total: "500", date: "2026-11-02" }] },
      { label: "Impressions", data: [{ total: "300", date: "2026-11-02" }] },
    ]);
    expect(parsed.views).toBe(240);
    expect(parsed.likes).toBe(30);
    expect(parsed.comments).toBe(4);
    expect(parsed.shares).toBe(6);
    expect(parsed.reach).toBe(500);
    expect(parsed.impressions).toBe(300);
    expect(metricViews(parsed)).toBe(240);
    expect(engagementRate(parsed)).toBeCloseTo(40 / 240);
    expect(parsed.raw["views"]).toBe(240);
  });

  it("handles plays instead of views and empty input", () => {
    const parsed = parseAnalytics([{ label: "Plays", data: [{ total: "50" }] }]);
    expect(metricViews(parsed)).toBe(50);
    expect(parseAnalytics(null)).toMatchObject({ likes: 0, comments: 0, shares: 0 });
    expect(parseAnalytics("junk")).toMatchObject({ likes: 0 });
  });
});

describe("parseUpload", () => {
  it("needs id and path", () => {
    expect(parseUpload({ id: "u1", path: "https://uploads.postiz.com/v.mp4", status: "ready" })).toEqual({ id: "u1", path: "https://uploads.postiz.com/v.mp4", status: "ready" });
    expect(parseUpload({ id: "u1" })).toBeNull();
    expect(parseUpload("x")).toBeNull();
  });
});

describe("providerSettings and postizPostEntry", () => {
  it("instagram gets post_type and reel defaults", () => {
    const settings = providerSettings("instagram", { postType: "story" });
    expect(settings).toMatchObject({ __type: "instagram", post_type: "story", is_trial_reel: false });
    const entry = postizPostEntry({
      integrationId: "int_ig",
      caption: "hello",
      media: [{ id: "m1", path: "https://uploads.postiz.com/v.mp4", thumbnailTimestamp: 1500 }],
    }, "instagram");
    expect(entry.integration).toEqual({ id: "int_ig" });
    expect(entry.value[0].image[0]).toMatchObject({ id: "m1", thumbnailTimestamp: 1500 });
    expect(entry.settings).toMatchObject({ __type: "instagram", post_type: "post" });
  });

  it("tiktok gets the required direct-post settings and caller overrides win", () => {
    const settings = providerSettings("tiktok", { settings: { privacy_level: "MUTUAL_FOLLOW_FRIENDS" } });
    expect(settings).toMatchObject({ __type: "tiktok", privacy_level: "MUTUAL_FOLLOW_FRIENDS", content_posting_method: "DIRECT_POST" });
  });
});

describe("buildCreatePostRequest", () => {
  const identifierOf = (id: string) => ({ int_ig: "instagram", int_x: "x" })[id];

  it("builds the Postiz create body", () => {
    const body = buildCreatePostRequest({
      type: "schedule",
      date: "2026-11-10T12:00:00.000Z",
      items: [
        { integrationId: "int_ig", caption: "cap", media: [{ id: "m1", path: "https://u/v.mp4" }] },
        { integrationId: "int_x", caption: "tweet", media: [{ id: "m2", path: "https://u/p.jpg" }] },
      ],
    }, identifierOf);
    expect(body).toMatchObject({
      type: "schedule",
      date: "2026-11-10T12:00:00.000Z",
      shortLink: false,
      tags: [],
    });
    const posts = (body as { posts: Array<{ settings: { __type: string } }> }).posts;
    expect(posts.map((post) => post.settings.__type)).toEqual(["instagram", "x"]);
  });

  it("refuses unresolved media urls, missing media, unknown integrations and an undated schedule", () => {
    expect(buildCreatePostRequest({ type: "now", items: [{ integrationId: "int_ig", media: [{ url: "https://v" }] }] }, identifierOf)).toEqual({ error: "media url not uploaded" });
    expect(buildCreatePostRequest({ type: "now", items: [{ integrationId: "int_ig", media: [] }] }, identifierOf)).toEqual({ error: "media required" });
    expect(buildCreatePostRequest({ type: "now", items: [{ integrationId: "nope", media: [{ id: "m", path: "p" }] }] }, identifierOf)).toEqual({ error: "unknown integration" });
    expect(buildCreatePostRequest({ type: "schedule", items: [{ integrationId: "int_ig", media: [{ id: "m", path: "p" }] }] }, identifierOf)).toEqual({ error: "schedule needs a date" });
    expect(buildCreatePostRequest({ type: "now", items: [] }, identifierOf)).toEqual({ error: "no items" });
  });
});

describe("campaignSchedule", () => {
  it("staggers one request per variant", () => {
    const requests = campaignSchedule(
      [
        { key: "a", caption: "A", media: { url: "https://v/a.mp4" } },
        { key: "b", caption: "B", media: { id: "m", path: "p" } },
        { key: "c", caption: "C", media: { url: "https://v/c.mp4" }, hook: "h", format: "f", cta: "cta" },
      ],
      { integrationId: "int_ig", startAt: "2026-11-10T10:00:00.000Z", spacingMinutes: 30 },
    );
    expect(requests).toHaveLength(3);
    expect(requests[0].date).toBe("2026-11-10T10:00:00.000Z");
    expect(requests[1].date).toBe("2026-11-10T10:30:00.000Z");
    expect(requests[2].date).toBe("2026-11-10T11:00:00.000Z");
    expect(requests[0].items[0].media).toEqual([{ url: "https://v/a.mp4" }]);
  });

  it("campaignRequest batches variants at one date", () => {
    const request = campaignRequest(
      [{ key: "a", caption: "A", media: { url: "https://v/a.mp4" } }],
      { integrationId: "int_ig", type: "now" },
    );
    expect(request.type).toBe("now");
    expect(request.items).toHaveLength(1);
    expect(request.date).toBeUndefined();
  });
});

describe("verdicts", () => {
  // Likes scale with views so engagement stays ~10% unless a case overrides it.
  const post = (views: number, likes = Math.round(views / 10), comments = 2, shares = 1) =>
    metrics({ views, likes, comments, shares, raw: {} });

  it("scales above baseline×1.5 with engagement, kills below baseline×0.5, holds between", () => {
    const baseline = 1_000;
    expect(verdictForMetrics(post(1_600), baseline)).toBe("scale");
    expect(verdictForMetrics(post(400), baseline)).toBe("kill");
    expect(verdictForMetrics(post(1_000), baseline)).toBe("hold");
    expect(verdictForMetrics(post(1_600, 0, 0, 0), baseline)).toBe("hold"); // scaled but no engagement
    expect(verdictForMetrics(null, baseline)).toBe("pending");
    expect(verdictForMetrics(metrics({ views: 0 }), baseline)).toBe("pending");
  });

  it("without a baseline only strong absolute numbers hold; the rest stay pending", () => {
    expect(verdictForMetrics(post(2_000, 100), 0)).toBe("hold");
    expect(verdictForMetrics(post(100, 50), 0)).toBe("pending");
  });

  it("baselineViews takes the median and campaignVerdicts maps per post", () => {
    expect(baselineViews([post(100), post(300), post(200)])).toBe(200);
    expect(baselineViews([post(100), post(300)])).toBe(200);
    expect(baselineViews([])).toBe(0);
    const verdicts = campaignVerdicts([
      { postId: "a", metrics: post(3_000) },
      { postId: "b", metrics: post(100) },
      { postId: "c", metrics: null },
    ]);
    // median of [3000, 100] = 1550 → a (3000 ≥ 2325) scale; b kill; c pending.
    expect(verdicts).toEqual([
      { postId: "a", verdict: "scale", views: 3_000 },
      { postId: "b", verdict: "kill", views: 100 },
      { postId: "c", verdict: "pending", views: 0 },
    ]);
  });
});
