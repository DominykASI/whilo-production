// The growth-publish slice on top of Postiz's public REST API (docs.postiz.com/public-api): connected channels,
// media posts and per-post analytics, shaped into typed results a person or an agent can act on. Pure: no fetch, no
// store, no i18n — the server client and the panel both map through these functions so tests pin one contract.
// Postiz is AGPL-3.0; only its published wire shapes are mirrored here, never its code.

/** A connected social channel, Postiz's "integration" (the API's word for what the UI calls a channel). */
export interface GrowthChannel {
  id: string;
  /** Provider id: instagram, instagram-standalone, tiktok, x, linkedin, threads, … (Postiz's 27). */
  identifier: string;
  name: string;
  profile?: string;
  picture?: string;
  disabled: boolean;
}

/** Media already uploaded to Postiz (`POST /public/v1/upload`'s answer) or a remote file the server fetches first. */
export type GrowthMediaInput =
  | { id: string; path: string; alt?: string; thumbnailTimestamp?: number }
  | { url: string; name?: string };

export type GrowthPublishType = "now" | "schedule" | "draft";

/** One post to one channel: caption plus media plus provider settings. */
export interface GrowthPostItem {
  integrationId: string;
  caption?: string;
  postType?: "post" | "story";
  media: GrowthMediaInput[];
  /** Extra provider settings merged over the defaults (e.g. TikTok's privacy_level). */
  settings?: Record<string, unknown>;
}

export interface GrowthPublishRequest {
  type: GrowthPublishType;
  /** ISO 8601 UTC; required for "schedule", ignored for "now". */
  date?: string;
  items: GrowthPostItem[];
}

/** A post as `GET /public/v1/posts` returns it. */
export interface GrowthPost {
  id: string;
  content?: string;
  publishDate?: string;
  releaseURL?: string;
  state: "QUEUE" | "PUBLISHED" | "ERROR" | "DRAFT" | string;
  error?: string | null;
  integration?: { id?: string; providerIdentifier?: string; name?: string; picture?: string };
}

/** Normalized metrics from `GET /public/v1/analytics/post/{id}`: each entry's latest total per label. */
export interface GrowthMetrics {
  /** Views/plays/impressions — whichever the platform reports, in priority order. */
  views?: number;
  impressions?: number;
  reach?: number;
  plays?: number;
  likes: number;
  comments: number;
  shares: number;
  saves?: number;
  followers?: number;
  /** Every label Postiz sent, lowercased, latest total. */
  raw: Record<string, number>;
}

export type GrowthVerdict = "scale" | "kill" | "hold" | "pending";

export interface GrowthThresholds {
  /** Views at or above baseline × scaleRatio → scale. */
  scaleRatio: number;
  /** Views at or below baseline × killRatio → kill. */
  killRatio: number;
  /** Minimum engagement (likes+comments+shares) / views for scale; below it a scaled post only holds. */
  minEngagement: number;
}

export const GROWTH_DEFAULT_THRESHOLDS: GrowthThresholds = { scaleRatio: 1.5, killRatio: 0.5, minEngagement: 0.02 };

const INSTAGRAM_PROVIDERS = new Set(["instagram", "instagram-standalone"]);

export function isInstagramChannel(channel: Pick<GrowthChannel, "identifier">): boolean {
  return INSTAGRAM_PROVIDERS.has(channel.identifier);
}

/** Channels that accept video posts through the public API. */
export function isVideoChannel(channel: Pick<GrowthChannel, "identifier">): boolean {
  return INSTAGRAM_PROVIDERS.has(channel.identifier) || channel.identifier === "tiktok" || channel.identifier === "youtube";
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/** `GET /public/v1/integrations` → typed channels; entries missing an id or identifier are dropped. */
export function parseChannels(raw: unknown): GrowthChannel[] {
  if (!Array.isArray(raw)) return [];
  const channels: GrowthChannel[] = [];
  for (const entry of raw) {
    const record = asRecord(entry);
    const id = asString(record?.id);
    const identifier = asString(record?.identifier);
    if (!record || !id || !identifier) continue;
    channels.push({
      id,
      identifier,
      name: asString(record.name) ?? identifier,
      profile: asString(record.profile),
      picture: asString(record.picture),
      disabled: record.disabled === true,
    });
  }
  return channels;
}

/** `GET /public/v1/posts` → typed posts; the response may be `{posts:[…]}` or a bare array. */
export function parsePosts(raw: unknown): GrowthPost[] {
  const list = Array.isArray(raw) ? raw : Array.isArray(asRecord(raw)?.posts) ? asRecord(raw)!.posts as unknown[] : [];
  const posts: GrowthPost[] = [];
  for (const entry of list) {
    const record = asRecord(entry);
    const id = asString(record?.id);
    if (!record || !id) continue;
    const integration = asRecord(record.integration);
    posts.push({
      id,
      content: asString(record.content),
      publishDate: asString(record.publishDate) ?? asString(record.publish_date),
      releaseURL: asString(record.releaseURL) ?? asString(record.release_url),
      state: asString(record.state) ?? "QUEUE",
      error: typeof record.error === "string" ? record.error : null,
      integration: integration ? {
        id: asString(integration.id),
        providerIdentifier: asString(integration.providerIdentifier) ?? asString(integration.provider_identifier),
        name: asString(integration.name),
        picture: asString(integration.picture),
      } : undefined,
    });
  }
  return posts;
}

/** `POST /public/v1/upload` → the media reference a post's `image` array takes. */
export function parseUpload(raw: unknown): { id: string; path: string; status?: string } | null {
  const record = asRecord(raw);
  const id = asString(record?.id);
  const path = asString(record?.path);
  return record && id && path ? { id, path, status: asString(record.status) } : null;
}

function latestTotal(series: unknown): number | undefined {
  if (!Array.isArray(series)) return undefined;
  for (let index = series.length - 1; index >= 0; index -= 1) {
    const total = asRecord(series[index])?.total;
    // Postiz sends totals as strings ("150"); accept both.
    const value = typeof total === "number" ? total : typeof total === "string" ? Number(total) : NaN;
    if (Number.isFinite(value)) return value;
  }
  return undefined;
}

/** `GET /public/v1/analytics/post/{id}` (array of {label, data:[{total,date}]}) → one flat metrics object. */
export function parseAnalytics(raw: unknown): GrowthMetrics {
  const metrics: GrowthMetrics = { likes: 0, comments: 0, shares: 0, raw: {} };
  if (!Array.isArray(raw)) return metrics;
  for (const entry of raw) {
    const record = asRecord(entry);
    const label = asString(record?.label)?.toLowerCase();
    const total = latestTotal(record?.data);
    if (!label || total === undefined) continue;
    metrics.raw[label] = total;
    if (label.includes("like")) metrics.likes = total;
    else if (label.includes("comment")) metrics.comments = total;
    else if (label.includes("share") || label.includes("repost") || label.includes("retweet")) metrics.shares = total;
    else if (label.includes("save")) metrics.saves = total;
    else if (label.includes("follower")) metrics.followers = total;
    else if (label.includes("reach")) metrics.reach = total;
    else if (label.includes("impression")) metrics.impressions = total;
    else if (label.includes("play") || label.includes("view")) {
      // Plays/views and impressions are distinct metrics; whichever the platform sends, keep the best view proxy.
      if (metrics.plays === undefined || total > (metrics.plays ?? 0)) metrics.plays = total;
      if (metrics.views === undefined || total > metrics.views) metrics.views = total;
    }
  }
  return metrics;
}

/** Best available reach figure: explicit views, else plays, impressions, reach. */
export function metricViews(metrics: GrowthMetrics): number {
  return metrics.views ?? metrics.plays ?? metrics.impressions ?? metrics.reach ?? 0;
}

/** (likes + comments + shares) / views; 0 when there is nothing to divide by. */
export function engagementRate(metrics: GrowthMetrics): number {
  const views = metricViews(metrics);
  return views > 0 ? (metrics.likes + metrics.comments + metrics.shares) / views : 0;
}

/** Provider settings for `POST /public/v1/posts`: `__type` is the integration's identifier. */
export function providerSettings(identifier: string, item: Pick<GrowthPostItem, "postType" | "settings">): Record<string, unknown> {
  const settings: Record<string, unknown> = { __type: identifier };
  if (INSTAGRAM_PROVIDERS.has(identifier)) {
    settings.post_type = item.postType ?? "post";
    settings.is_trial_reel = false;
    settings.collaborators = [];
  } else if (identifier === "tiktok") {
    Object.assign(settings, {
      privacy_level: "PUBLIC_TO_EVERYONE",
      duet: false,
      stitch: false,
      comment: true,
      autoAddMusic: false,
      brand_content_toggle: false,
      brand_organic_toggle: false,
      content_posting_method: "DIRECT_POST",
      video_made_with_ai: false,
    });
  } else if (identifier === "youtube") {
    settings.type = "public";
  }
  return { ...settings, ...item.settings };
}

/** One Postiz `posts[]` entry. `media` must already be `{id, path}` pairs — callers resolve `url` inputs first. */
export function postizPostEntry(item: GrowthPostItem & { media: { id: string; path: string; alt?: string; thumbnailTimestamp?: number }[] }, identifier: string) {
  return {
    integration: { id: item.integrationId },
    value: [{
      content: item.caption ?? "",
      image: item.media.map((media) => ({
        id: media.id,
        path: media.path,
        ...(media.alt ? { alt: media.alt } : {}),
        ...(media.thumbnailTimestamp !== undefined ? { thumbnailTimestamp: media.thumbnailTimestamp } : {}),
      })),
    }],
    settings: providerSettings(identifier, item),
  };
}

/** The `POST /public/v1/posts` body for a publish request; `identifierOf` resolves each item's channel provider. */
export function buildCreatePostRequest(request: GrowthPublishRequest, identifierOf: (integrationId: string) => string | undefined): Record<string, unknown> | { error: string } {
  if (request.items.length === 0) return { error: "no items" };
  if (request.type === "schedule" && !request.date) return { error: "schedule needs a date" };
  const posts = [];
  for (const item of request.items) {
    const unresolved = item.media.filter((media): media is { url: string; name?: string } => "url" in media);
    if (unresolved.length > 0) return { error: "media url not uploaded" };
    const media = item.media as { id: string; path: string; alt?: string; thumbnailTimestamp?: number }[];
    if (media.length === 0) return { error: "media required" };
    const identifier = identifierOf(item.integrationId);
    if (!identifier) return { error: "unknown integration" };
    posts.push(postizPostEntry({ ...item, media }, identifier));
  }
  return {
    type: request.type,
    // `date` is required by Postiz's schema even for "now" (which ignores it); send now, not the epoch.
    date: request.date ?? new Date().toISOString(),
    shortLink: false,
    tags: [],
    posts,
  };
}

export interface GrowthVariant {
  key: string;
  caption: string;
  /** Remote video the server uploads to Postiz, or media already uploaded. */
  media: GrowthMediaInput;
  /** Extra dimensions the campaign varies (hook, format, cta) — carried for reporting, not sent to Postiz. */
  hook?: string;
  format?: string;
  cta?: string;
}

/** The 10-video test campaign as one publish request: a post per variant at the request's single `date`.
 * Postiz's create body carries one top-level `date`, so staggering needs `campaignSchedule` instead. */
export function campaignRequest(variants: GrowthVariant[], options: {
  integrationId: string;
  type?: GrowthPublishType;
  date?: string;
  postType?: "post" | "story";
}): GrowthPublishRequest {
  const type = options.type ?? "schedule";
  return {
    type,
    ...(type === "schedule" ? { date: options.date ?? new Date().toISOString() } : {}),
    items: variants.map((variant) => ({
      integrationId: options.integrationId,
      caption: variant.caption,
      postType: options.postType,
      media: [variant.media],
    })),
  };
}

/** Staggered single-post requests, one per variant — the shape the routes publish when posts need distinct times. */
export function campaignSchedule(variants: GrowthVariant[], options: {
  integrationId: string;
  type?: GrowthPublishType;
  startAt?: string;
  spacingMinutes?: number;
}): GrowthPublishRequest[] {
  const spacing = options.spacingMinutes ?? 60;
  const start = options.startAt ? Date.parse(options.startAt) : Date.now();
  const type = options.type ?? "schedule";
  return variants.map((variant, index) => ({
    type,
    ...(type === "schedule" ? { date: new Date(start + index * spacing * 60_000).toISOString() } : {}),
    items: [{ integrationId: options.integrationId, caption: variant.caption, media: [variant.media] }],
  }));
}

/** Median views across posts — the campaign's own baseline when none is given. */
export function baselineViews(metrics: GrowthMetrics[]): number {
  const views = metrics.map(metricViews).filter((value) => value > 0).sort((a, b) => a - b);
  if (views.length === 0) return 0;
  const mid = Math.floor(views.length / 2);
  return views.length % 2 === 0 ? (views[mid - 1] + views[mid]) / 2 : views[mid];
}

/**
 * Scale verdict for one post against a baseline (usually the campaign median or a prior-period number):
 * scale at ≥ baseline × scaleRatio with enough engagement, kill at ≤ baseline × killRatio, hold between.
 * Without a baseline, fall back to absolute floors: views ≥ 1 000 and engagement ≥ minEngagement → hold (never
 * auto-scale without something to beat), otherwise pending until there is data.
 */
export function verdictForMetrics(metrics: GrowthMetrics | null | undefined, baseline: number, thresholds: GrowthThresholds = GROWTH_DEFAULT_THRESHOLDS): GrowthVerdict {
  if (!metrics) return "pending";
  const views = metricViews(metrics);
  if (views <= 0) return "pending";
  const engagement = engagementRate(metrics);
  if (baseline > 0) {
    if (views <= baseline * thresholds.killRatio) return "kill";
    if (views >= baseline * thresholds.scaleRatio && engagement >= thresholds.minEngagement) return "scale";
    return "hold";
  }
  return views >= 1_000 && engagement >= thresholds.minEngagement ? "hold" : "pending";
}

/** Per-post verdicts for a campaign, baseline = median views of the measured posts (or an explicit baseline). */
export function campaignVerdicts(entries: { postId: string; metrics: GrowthMetrics | null }[], options: {
  baseline?: number;
  thresholds?: GrowthThresholds;
} = {}): { postId: string; verdict: GrowthVerdict; views: number }[] {
  const measured = entries.filter((entry) => entry.metrics && metricViews(entry.metrics) > 0);
  const baseline = options.baseline ?? baselineViews(measured.map((entry) => entry.metrics!));
  return entries.map((entry) => ({
    postId: entry.postId,
    verdict: verdictForMetrics(entry.metrics, baseline, options.thresholds),
    views: entry.metrics ? metricViews(entry.metrics) : 0,
  }));
}
