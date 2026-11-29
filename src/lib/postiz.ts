import { api } from "@/state/store";
import { t } from "@/lib/i18n";
import { POSTIZ_SERVER } from "../../shared/postiz";
import type { GrowthChannel, GrowthMediaInput, GrowthMetrics, GrowthPost, GrowthPublishRequest } from "./growth-posts";

export const POSTIZ_API = "/api/postiz";
export const GROWTH_API = `${POSTIZ_API}/growth`;

/** What the Apps search box matches for the Postiz card. */
export const POSTIZ_SEARCH = "postiz social media posts schedule linkedin instagram facebook tiktok threads bluesky";

/** Where the card sits among the catalog's categories. */
export const POSTIZ_CATALOG_CARD = { slug: POSTIZ_SERVER, categories: ["Social"] };

export function postizHost(address: string): string {
  try { return new URL(address.trim()).host; } catch { return address.trim(); }
}

/** A refusal from the Postiz routes or a key save, in the app's language. */
export function postizErrorText(cause: unknown, address: string): string {
  const body = (cause as { body?: { code?: unknown; error?: unknown } } | null)?.body;
  const code = typeof body?.code === "string" ? body.code : null;
  const host = postizHost(address);
  if (code === "key_rejected") return t("postiz.error.keyRejected");
  if (code === "needs_key") return t("postiz.growth.needsKey");
  if (code === "rate_limited") return t("postiz.growth.rateLimited");
  if (code === "unreachable") return t("postiz.error.unreachable", { host });
  if (code === "not_postiz") return t("postiz.error.notPostiz", { host });
  if (code === "address") return t("postiz.error.address");
  if (code === "taken") return t("postiz.taken");
  if (typeof body?.error === "string" && body.error) return body.error;
  return cause instanceof Error ? cause.message : String(cause);
}

/** The desktop's credential bridge throws the server's refusal as text: its known sentences map back to their codes. */
export function postizSaveErrorText(cause: unknown, address: string): string {
  const message = cause instanceof Error ? cause.message : "";
  if (/didn't accept this API key/u.test(message) || (cause as { name?: string } | null)?.name === "KeyRejected") return t("postiz.error.keyRejected");
  if (/Couldn't reach a Postiz server/u.test(message)) return t("postiz.error.unreachable", { host: postizHost(address) });
  if (/didn't answer like Postiz/u.test(message)) return t("postiz.error.notPostiz", { host: postizHost(address) });
  return postizErrorText(cause, address);
}

// Growth publishing: Postiz's public REST API through the server's /api/postiz/growth routes. These need the saved
// organisation API key — a sign-in-only connection answers `needs_key`, which postizErrorText already words plainly.

/** Connected channels (Postiz "integrations"). */
export async function growthChannels(): Promise<GrowthChannel[]> {
  const answer = await api<{ channels?: GrowthChannel[] }>(`${GROWTH_API}/channels`);
  return Array.isArray(answer?.channels) ? answer.channels : [];
}

/** Push a remote video through Postiz's upload (the server re-encodes it for the platforms). */
export async function growthUpload(url: string): Promise<{ id: string; path: string; status?: string }> {
  return api(`${GROWTH_API}/upload`, { method: "POST", body: JSON.stringify({ url }) });
}

/** Publish one batch (type now/schedule/draft) across channels. */
export async function growthPublish(request: GrowthPublishRequest): Promise<{ postIds: string[] }> {
  return api(`${GROWTH_API}/publish`, { method: "POST", body: JSON.stringify(request) });
}

export interface GrowthCampaignBody {
  integrationId: string;
  type?: "now" | "schedule" | "draft";
  startAt?: string;
  spacingMinutes?: number;
  postType?: "post" | "story";
  variants: { key: string; caption: string; media: GrowthMediaInput; hook?: string; format?: string; cta?: string }[];
}

export interface GrowthCampaignResult {
  posts: { key: string; ok: boolean; postIds?: string[]; error?: string; code?: string }[];
}

/** The N-video test campaign: one Postiz post per variant, staggered, per-variant outcomes. */
export async function growthCampaign(body: GrowthCampaignBody): Promise<GrowthCampaignResult> {
  return api(`${GROWTH_API}/campaign`, { method: "POST", body: JSON.stringify(body) });
}

/** Posts in a date window (defaults: the last 30 days, server-side). */
export async function growthPosts(range: { startDate?: string; endDate?: string } = {}): Promise<GrowthPost[]> {
  const query = new URLSearchParams();
  if (range.startDate) query.set("startDate", range.startDate);
  if (range.endDate) query.set("endDate", range.endDate);
  const suffix = query.size ? `?${query}` : "";
  const answer = await api<{ posts?: GrowthPost[] }>(`${GROWTH_API}/posts${suffix}`);
  return Array.isArray(answer?.posts) ? answer.posts : [];
}

/** Normalized metrics for one published post. */
export async function growthMetrics(postId: string, days = 7): Promise<GrowthMetrics> {
  return api(`${GROWTH_API}/posts/${encodeURIComponent(postId)}/metrics?days=${days}`);
}
