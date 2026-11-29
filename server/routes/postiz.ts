import { userError, userErrorFields } from "../user-errors.ts";
// The Apps card's Postiz routes, for the owner or an admin (request-auth.ts leaves every one off a client's list):
//   GET    /api/postiz                 the connection: how it signs in and where, never a key or a token
//   POST   /api/postiz/sign-in         the `postiz` server set up for Postiz Cloud's sign-in; /api/mcp/servers/postiz/sign-in runs it
//   POST   /api/postiz/key-check       { key, address? } → { ok, tools } or a plain refusal; nothing is saved
//   POST   /api/postiz/check           the saved connection checked again (a revoked sign-in or key shows as such)
//   DELETE /api/postiz                 signed out and the server removed; the key goes with the save that stores it
// Growth publishing (Postiz's public REST API, needs the saved organisation key — a sign-in alone gets needs_key):
//   GET    /api/postiz/growth/channels                     connected channels (integrations)
//   POST   /api/postiz/growth/upload        { url }        a remote video pushed through Postiz's upload (adjust=true)
//   POST   /api/postiz/growth/publish       GrowthPublishRequest → { postIds }
//   POST   /api/postiz/growth/campaign      { variants, integrationId, … } → one publish per variant, staggered
//   GET    /api/postiz/growth/posts?startDate&endDate      posts in the window
//   GET    /api/postiz/growth/posts/:id/metrics?days=7     normalized metrics for one post
import type { Postiz } from "../postiz/service.ts";
import type { PostizGrowth } from "../postiz/growth.ts";
import { campaignSchedule, type GrowthPublishRequest, type GrowthVariant } from "../../src/lib/growth-posts.ts";
import { PASS, type RouteHandler } from "./table.ts";

export interface PostizRouteDeps {
  postiz: Postiz;
  growth?: PostizGrowth;
}

const GROWTH_PREFIX = "/api/postiz/growth";
const MAX_CAMPAIGN_VARIANTS = 25;
const MAX_ITEMS = 25;

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);

function mediaInputOk(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (typeof value.id === "string" && typeof value.path === "string") return true;
  return typeof value.url === "string" && /^https?:\/\//u.test(value.url);
}

/** The publish body, checked just enough that a malformed one never reaches Postiz. */
function publishRequestOk(body: unknown): body is GrowthPublishRequest {
  if (!isRecord(body)) return false;
  if (body.type !== "now" && body.type !== "schedule" && body.type !== "draft") return false;
  if (body.type === "schedule" && (typeof body.date !== "string" || Number.isNaN(Date.parse(body.date)))) return false;
  if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > MAX_ITEMS) return false;
  return body.items.every((item) => isRecord(item)
    && typeof item.integrationId === "string" && item.integrationId.length > 0
    && Array.isArray(item.media) && item.media.length > 0 && item.media.length <= 10 && item.media.every(mediaInputOk)
    && (item.caption === undefined || typeof item.caption === "string")
    && (item.postType === undefined || item.postType === "post" || item.postType === "story")
    && (item.settings === undefined || isRecord(item.settings)));
}

function variantOk(value: unknown): value is GrowthVariant {
  return isRecord(value) && typeof value.key === "string" && typeof value.caption === "string"
    && mediaInputOk(value.media);
}

export function createPostizRoutes(deps: PostizRouteDeps): RouteHandler {
  const { postiz, growth } = deps;
  return async ({ req, res, path, method, auth, json, readBody }) => {
    if (path !== "/api/postiz" && !path.startsWith("/api/postiz/")) return PASS;
    if (!auth.scopes.includes("admin")) return json(res, 403, { ...userError("serverError.postiz.adminOnly") });
    res.setHeader("Cache-Control", "no-store");

    if (path === GROWTH_PREFIX || path.startsWith(`${GROWTH_PREFIX}/`)) {
      if (!growth) return json(res, 503, { error: "Growth publishing is not available on this server.", code: "unavailable" });
      const sub = path.slice(GROWTH_PREFIX.length);
      const url = new URL(req.url ?? path, "http://localhost");
      if (method === "GET" && (sub === "/channels" || sub === "")) {
        const controller = new AbortController();
        const hangUp = () => { if (!res.writableEnded) controller.abort(); };
        res.once("close", hangUp);
        try {
          const result = await growth.channels(controller.signal);
          return result.ok ? json(res, 200, { channels: result.value }) : json(res, result.status, { error: result.error, code: result.code, ...userErrorFields(result) });
        } finally {
          res.off("close", hangUp);
        }
      }
      if (method === "GET" && sub === "/posts") {
        const controller = new AbortController();
        const hangUp = () => { if (!res.writableEnded) controller.abort(); };
        res.once("close", hangUp);
        try {
          const result = await growth.posts({ startDate: url.searchParams.get("startDate") ?? undefined, endDate: url.searchParams.get("endDate") ?? undefined }, controller.signal);
          return result.ok ? json(res, 200, { posts: result.value }) : json(res, result.status, { error: result.error, code: result.code, ...userErrorFields(result) });
        } finally {
          res.off("close", hangUp);
        }
      }
      const metricsMatch = sub.match(/^\/posts\/([^/]+)\/metrics$/u);
      if (method === "GET" && metricsMatch) {
        const controller = new AbortController();
        const hangUp = () => { if (!res.writableEnded) controller.abort(); };
        res.once("close", hangUp);
        try {
          const days = Number(url.searchParams.get("days") ?? "7");
          const result = await growth.metrics(decodeURIComponent(metricsMatch[1]), days, controller.signal);
          return result.ok ? json(res, 200, result.value) : json(res, result.status, { error: result.error, code: result.code, ...userErrorFields(result) });
        } finally {
          res.off("close", hangUp);
        }
      }
      if (method !== "POST") return json(res, 405, { error: "method not allowed" });
      if (!String(req.headers["content-type"] ?? "").toLowerCase().startsWith("application/json")) {
        return json(res, 415, { error: "content-type must be application/json" });
      }
      const body = await readBody(req, 262_144);
      if (sub === "/upload") {
        const raw = isRecord(body) && typeof body.url === "string" ? body.url.trim() : "";
        if (!raw || raw.length > 2_048) return json(res, 400, { ...userError("serverError.postiz.mediaUrl"), code: "address" });
        const controller = new AbortController();
        const hangUp = () => { if (!res.writableEnded) controller.abort(); };
        res.once("close", hangUp);
        try {
          const result = await growth.uploadMedia(raw, controller.signal);
          return result.ok ? json(res, 200, result.value) : json(res, result.status, { error: result.error, code: result.code, ...userErrorFields(result) });
        } finally {
          res.off("close", hangUp);
        }
      }
      if (sub === "/publish") {
        if (!publishRequestOk(body)) return json(res, 400, { ...userError("serverError.postiz.publishBody"), code: "rejected" });
        const controller = new AbortController();
        const hangUp = () => { if (!res.writableEnded) controller.abort(); };
        res.once("close", hangUp);
        try {
          const result = await growth.publish(body, controller.signal);
          return result.ok ? json(res, 200, result.value) : json(res, result.status, { error: result.error, code: result.code, ...userErrorFields(result) });
        } finally {
          res.off("close", hangUp);
        }
      }
      if (sub === "/campaign") {
        if (!isRecord(body) || typeof body.integrationId !== "string" || !Array.isArray(body.variants) || body.variants.length === 0 || body.variants.length > MAX_CAMPAIGN_VARIANTS || !body.variants.every(variantOk)) {
          return json(res, 400, { ...userError("serverError.postiz.campaignBody"), code: "rejected" });
        }
        const type = body.type === "now" || body.type === "draft" ? body.type : "schedule";
        const postType = body.postType === "post" || body.postType === "story" ? body.postType : undefined;
        const variants = body.variants as GrowthVariant[];
        const requests = campaignSchedule(variants, {
          integrationId: body.integrationId,
          type,
          startAt: typeof body.startAt === "string" ? body.startAt : undefined,
          spacingMinutes: typeof body.spacingMinutes === "number" ? body.spacingMinutes : undefined,
        });
        const controller = new AbortController();
        const hangUp = () => { if (!res.writableEnded) controller.abort(); };
        res.once("close", hangUp);
        try {
          // Each variant is its own Postiz post so each can carry its own publish time; one bad variant does not
          // stop the rest — the answer reports per-variant outcomes.
          const posts: { key: string; ok: boolean; postIds?: string[]; error?: string; code?: string }[] = [];
          for (const [index, request] of requests.entries()) {
            if (controller.signal.aborted) break;
            const withMeta: GrowthPublishRequest = { ...request, items: [{ ...request.items[0], postType }] };
            const result = await growth.publish(withMeta, controller.signal);
            posts.push(result.ok
              ? { key: variants[index].key, ok: true, postIds: result.value.postIds }
              : { key: variants[index].key, ok: false, error: result.error, code: result.code });
          }
          return json(res, 200, { posts });
        } finally {
          res.off("close", hangUp);
        }
      }
      return json(res, 404, { error: "not found" });
    }
    if (path === "/api/postiz") {
      if (method === "GET") return json(res, 200, postiz.status());
      if (method !== "DELETE") return json(res, 405, { error: "method not allowed" });
      const done = await postiz.disconnect();
      return done.ok ? json(res, 200, done.status) : json(res, done.status, { error: done.error, code: done.code, ...userErrorFields(done) });
    }
    if (method !== "POST") return json(res, 405, { error: "method not allowed" });
    if (path === "/api/postiz/sign-in") {
      const prepared = postiz.prepareSignIn();
      return prepared.ok ? json(res, 200, prepared.status) : json(res, prepared.status, { error: prepared.error, code: prepared.code, ...userErrorFields(prepared) });
    }
    if (path === "/api/postiz/check") {
      const controller = new AbortController();
      const hangUp = () => { if (!res.writableEnded) controller.abort(); };
      res.once("close", hangUp);
      try {
        return json(res, 200, await postiz.recheck(controller.signal));
      } finally {
        res.off("close", hangUp);
      }
    }
    if (path === "/api/postiz/key-check") {
      if (!String(req.headers["content-type"] ?? "").toLowerCase().startsWith("application/json")) {
        return json(res, 415, { error: "content-type must be application/json" });
      }
      const body = await readBody(req, 8_192);
      const key = typeof body?.key === "string" ? body.key.trim() : "";
      if (!key || key.length > 512 || /\s/u.test(key)) return json(res, 400, { ...userError("serverError.postiz.keyAlone"), code: "key_rejected" });
      if (body?.address !== undefined && typeof body.address !== "string") return json(res, 400, { ...userError("serverError.postiz.addressAsText"), code: "address" });
      const checked = await postiz.checkKey(body?.address, key);
      return checked.ok ? json(res, 200, checked) : json(res, checked.status, { ok: false, error: checked.error, code: checked.code, ...userErrorFields(checked) });
    }
    return json(res, 404, { error: "not found" });
  };
}
