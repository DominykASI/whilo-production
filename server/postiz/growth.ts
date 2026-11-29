import { userErrorFields } from "../user-errors.ts";
// Postiz's public REST API (docs.postiz.com/public-api) for the growth slice: channels, media posts and per-post
// analytics. The MCP connection (service.ts) hands posts to bots; this client is the deterministic path the growth
// routes and the publish panel use. It authenticates with the organisation API key saved for the `postiz` card —
// Postiz's public API takes the key itself in `Authorization`, and a sign-in (`pos_`) token only speaks MCP, so a
// sign-in-only connection gets a plain `needs_key` refusal. Security: the key is sent only to the address it was
// saved for, and no answer carries it.
import {
  buildCreatePostRequest, parseAnalytics, parseChannels, parsePosts, parseUpload,
  type GrowthChannel, type GrowthMediaInput, type GrowthMetrics, type GrowthPost, type GrowthPublishRequest,
} from "../../src/lib/growth-posts.ts";
import type { AppConfig } from "../config.ts";
import { POSTIZ_CLOUD } from "../../shared/postiz.ts";
import { postizAddress, postizCloud } from "./connection.ts";
import type { PostizProblem } from "./service.ts";

export type GrowthProblem = PostizProblem | "needs_key" | "rate_limited" | "rejected" | "key_refused";
export type GrowthRefusal = { status: number; error: string; errorKey?: string; errorParams?: import("../../shared/server-text.ts").ServerTextParams; code: GrowthProblem };
export type GrowthResult<T> = { ok: true; value: T } | ({ ok: false } & GrowthRefusal);

const OK = <T>(value: T): GrowthResult<T> => ({ ok: true, value });
const FAIL = <T>(refusal: GrowthRefusal): GrowthResult<T> => ({ ok: false, ...refusal });

export interface PostizGrowthDeps {
  cfg(): Pick<AppConfig, "postiz">;
  /** Plain http to this computer's own Postiz: the desktop only, never a Cloud. */
  loopback: boolean;
  fetch?: typeof fetch;
  now?: () => number;
}

const REQUEST_MS = 30_000;
const UPLOAD_MAX_BYTES = 100 * 1024 * 1024;
const MEDIA_URL_MAX_BYTES = UPLOAD_MAX_BYTES;

/** `https://api.postiz.com/public/v1` on Postiz Cloud, `https://{server}/api/public/v1` on a self-hosted Postiz.
 * POSTIZ_CLOUD counts too: an env stand-in (tests) changes postizCloud(), never the real Cloud's address. */
export function growthApiBase(address: string): string {
  return address === postizCloud() || address === POSTIZ_CLOUD ? `${address}/public/v1` : `${address}/api/public/v1`;
}

/** http(s) without credentials, the same rule postizAddress applies to the server address itself. */
export function mediaUrlAllowed(raw: string, loopback: boolean): boolean {
  try {
    const url = new URL(raw);
    if (url.protocol === "https:") return !url.username && !url.password;
    return url.protocol === "http:" && loopback && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function createPostizGrowth(deps: PostizGrowthDeps) {
  const doFetch = deps.fetch ?? fetch;
  const now = deps.now ?? Date.now;

  /** The saved key and the public API base it belongs to, or why there is none. */
  const ready = (): { ok: true; key: string; base: string } | ({ ok: false } & GrowthRefusal) => {
    const key = deps.cfg().postiz?.key?.trim() ?? "";
    if (!key) {
      return { ok: false, status: 409, code: "needs_key",
        error: "Growth publishing needs the Postiz organisation API key. Connect Postiz with an API key (Apps → Postiz → Use an API key instead); a sign-in alone only gives bots the MCP tools." };
    }
    const saved = postizAddress(deps.cfg().postiz?.url, { loopback: deps.loopback });
    if (!saved.ok) return { ok: false, status: 400, code: "address", error: saved.error, ...userErrorFields(saved) };
    return { ok: true, key, base: growthApiBase(saved.address) };
  };

  const call = async <T>(base: string, key: string, path: string, init: { method?: string; body?: RequestInit["body"]; headers?: Record<string, string>; signal?: AbortSignal } = {}): Promise<GrowthResult<T>> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_MS);
    const hangUp = () => controller.abort();
    init.signal?.addEventListener("abort", hangUp, { once: true });
    let response: Response;
    try {
      response = await doFetch(`${base}${path}`, {
        method: init.method ?? "GET",
        headers: { Authorization: key, ...(init.body && !(init.body instanceof FormData) ? { "content-type": "application/json" } : {}), ...init.headers },
        body: init.body,
        signal: controller.signal,
      });
    } catch {
      return FAIL({ status: 502, code: "unreachable", error: "Couldn't reach the Postiz server. Check the saved address and try again." });
    } finally {
      clearTimeout(timer);
      init.signal?.removeEventListener("abort", hangUp);
    }
    if (response.status === 401 || response.status === 403) {
      return FAIL({ status: 502, code: "key_refused", error: "Postiz didn't accept the saved API key for publishing. Check it under Postiz → Settings → Public API." });
    }
    if (response.status === 429) {
      return FAIL({ status: 429, code: "rate_limited", error: "Postiz's public API allows 30 requests an hour on Postiz Cloud. Wait and try again." });
    }
    let payload: unknown = null;
    const text = await response.text().catch(() => "");
    try { payload = text ? JSON.parse(text) : null; } catch { payload = null; }
    if (!response.ok) {
      const message = typeof (payload as { message?: unknown })?.message === "string" ? (payload as { message: string }).message
        : typeof (payload as { error?: unknown })?.error === "string" ? (payload as { error: string }).error
        : `Postiz answered ${response.status}`;
      return FAIL({ status: 502, code: "rejected", error: message });
    }
    return OK(payload as T);
  };

  /** `GET /integrations` → channels, disabled ones included (the panel marks them). */
  const channels = async (signal?: AbortSignal): Promise<GrowthResult<GrowthChannel[]>> => {
    const target = ready();
    if (!target.ok) return target;
    const result = await call<unknown>(target.base, target.key, "/integrations", { signal });
    return result.ok ? OK(parseChannels(result.value)) : result;
  };

  /** Fetch a remote video and push it through `POST /upload` with `adjust=true` (Postiz re-encodes to H.264 MP4
   * within platform limits). Only http(s) media URLs, capped at 100 MB. */
  const uploadMedia = async (rawUrl: string, signal?: AbortSignal): Promise<GrowthResult<{ id: string; path: string; status?: string }>> => {
    const target = ready();
    if (!target.ok) return target;
    if (!mediaUrlAllowed(rawUrl, deps.loopback)) {
      return FAIL({ status: 400, code: "address", error: "The media URL must be https (http only to this computer) with no credentials in it." });
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_MS);
    linkAbort(signal, controller);
    let remote: Response;
    try {
      remote = await doFetch(rawUrl, { signal: controller.signal });
    } catch {
      return FAIL({ status: 502, code: "unreachable", error: "Couldn't fetch the media file. Check the URL and try again." });
    } finally {
      clearTimeout(timer);
    }
    if (!remote.ok) return FAIL({ status: 502, code: "rejected", error: `The media URL answered ${remote.status}.` });
    const length = Number(remote.headers.get("content-length") ?? 0);
    if (length > MEDIA_URL_MAX_BYTES) return FAIL({ status: 413, code: "rejected", error: "The media file is over 100 MB." });
    const type = remote.headers.get("content-type") ?? "";
    if (type && !type.startsWith("video/") && type !== "application/octet-stream") {
      return FAIL({ status: 400, code: "rejected", error: `Postiz takes video files; the URL served ${type}.` });
    }
    const bytes = new Uint8Array(await remote.arrayBuffer());
    if (bytes.byteLength > MEDIA_URL_MAX_BYTES) return FAIL({ status: 413, code: "rejected", error: "The media file is over 100 MB." });
    const form = new FormData();
    form.set("adjust", "true");
    form.set("file", new Blob([bytes], { type: type || "video/mp4" }), fileName(rawUrl));
    const uploaded = await call<unknown>(target.base, target.key, "/upload", { method: "POST", body: form, signal });
    if (!uploaded.ok) return uploaded;
    const media = parseUpload(uploaded.value);
    return media ? OK(media) : FAIL({ status: 502, code: "rejected", error: "Postiz's upload answer didn't name the media." });
  };

  /** Postiz Cloud's public API allows 30 requests an hour; the identifier map is cached so a campaign of publishes
   * does not spend a call per post just to learn the provider names. */
  let identifierCache: { at: number; map: Map<string, string> } | null = null;
  const identifiers = async (target: { base: string; key: string }, signal?: AbortSignal): Promise<GrowthResult<Map<string, string>>> => {
    if (identifierCache && now() - identifierCache.at < 5 * 60_000) return OK(identifierCache.map);
    const channels = await call<unknown>(target.base, target.key, "/integrations", { signal });
    if (!channels.ok) return channels;
    const map = new Map(parseChannels(channels.value).map((channel) => [channel.id, channel.identifier]));
    identifierCache = { at: now(), map };
    return OK(map);
  };

  /** Resolve every `url` media input through /upload, then `POST /posts` with the whole batch in one call. */
  const publish = async (request: GrowthPublishRequest, signal?: AbortSignal): Promise<GrowthResult<{ postIds: string[] }>> => {
    const target = ready();
    if (!target.ok) return target;
    const known = await identifiers(target, signal);
    if (!known.ok) return known;
    const identifierOf = (id: string) => known.value.get(id);
    const resolved: GrowthPublishRequest = { ...request, items: [] };
    for (const item of request.items) {
      const media: { id: string; path: string; alt?: string; thumbnailTimestamp?: number }[] = [];
      for (const input of item.media as GrowthMediaInput[]) {
        if ("url" in input) {
          const uploaded = await uploadMedia(input.url, signal);
          if (!uploaded.ok) return uploaded;
          media.push({ id: uploaded.value.id, path: uploaded.value.path });
        } else {
          media.push({ id: input.id, path: input.path, ...(input.alt ? { alt: input.alt } : {}), ...(input.thumbnailTimestamp !== undefined ? { thumbnailTimestamp: input.thumbnailTimestamp } : {}) });
        }
      }
      resolved.items.push({ ...item, media });
    }
    const body = buildCreatePostRequest(resolved, identifierOf);
    if ("error" in body) return FAIL({ status: 400, code: "rejected", error: typeof body.error === "string" ? body.error : "invalid publish request" });
    const created = await call<unknown>(target.base, target.key, "/posts", { method: "POST", body: JSON.stringify(body), signal });
    if (!created.ok) return created;
    return OK({ postIds: postIdsOf(created.value) });
  };

  /** `GET /posts?startDate&endDate` → posts in the window (the caller picks the range; default: last 30 days). */
  const posts = async (options: { startDate?: string; endDate?: string } = {}, signal?: AbortSignal): Promise<GrowthResult<GrowthPost[]>> => {
    const target = ready();
    if (!target.ok) return target;
    const end = options.endDate ?? new Date(now()).toISOString();
    const start = options.startDate ?? new Date(now() - 30 * 24 * 60 * 60_000).toISOString();
    if (Number.isNaN(Date.parse(start)) || Number.isNaN(Date.parse(end))) {
      return FAIL({ status: 400, code: "rejected", error: "startDate and endDate must be ISO 8601 dates." });
    }
    const result = await call<unknown>(target.base, target.key, `/posts?startDate=${encodeURIComponent(start)}&endDate=${encodeURIComponent(end)}`, { signal });
    return result.ok ? OK(parsePosts(result.value)) : result;
  };

  /** `GET /analytics/post/{id}?date=N` → normalized metrics. */
  const metrics = async (postId: string, days = 7, signal?: AbortSignal): Promise<GrowthResult<GrowthMetrics>> => {
    const target = ready();
    if (!target.ok) return target;
    if (!/^[A-Za-z0-9_-]{1,128}$/u.test(postId)) return FAIL({ status: 400, code: "rejected", error: "That doesn't look like a Postiz post id." });
    const span = Number.isFinite(days) ? Math.min(90, Math.max(1, Math.floor(days))) : 7;
    const result = await call<unknown>(target.base, target.key, `/analytics/post/${encodeURIComponent(postId)}?date=${span}`, { signal });
    return result.ok ? OK(parseAnalytics(result.value)) : result;
  };

  return { ready, channels, uploadMedia, publish, posts, metrics };
}

export type PostizGrowth = ReturnType<typeof createPostizGrowth>;

function linkAbort(signal: AbortSignal | undefined, controller: AbortController) {
  if (!signal) return;
  if (signal.aborted) controller.abort();
  else signal.addEventListener("abort", () => controller.abort(), { once: true });
}


function fileName(url: string): string {
  try {
    const name = new URL(url).pathname.split("/").filter(Boolean).at(-1) ?? "video.mp4";
    return /\.[a-z0-9]{2,5}$/iu.test(name) ? name : `${name}.mp4`;
  } catch {
    return "video.mp4";
  }
}

/** Post ids out of Postiz's create answer: `{postId}`/`{id}` entries in `created`, `posts`, or a bare array. */
function postIdsOf(raw: unknown): string[] {
  const record = raw !== null && typeof raw === "object" ? raw as Record<string, unknown> : null;
  const list = Array.isArray(raw) ? raw : Array.isArray(record?.created) ? record.created
    : Array.isArray(record?.posts) ? record.posts : [];
  const ids: string[] = [];
  for (const entry of list) {
    const item = entry !== null && typeof entry === "object" ? entry as Record<string, unknown> : null;
    const id = typeof item?.postId === "string" ? item.postId : typeof item?.id === "string" ? item.id : undefined;
    if (id) ids.push(id);
  }
  return ids;
}
