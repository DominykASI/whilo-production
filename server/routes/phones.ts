import { userError } from "../user-errors.ts";
// /api/phones: a paired phone offering its own apps (calendar, contacts, ...) to this server's bots. The phone is known by
// what authenticated it (a Cloud session, or the companion sidecar's device header), never by anything in the body.
import { phoneJobOutcome, PHONE_SEND_TIMEOUT_MS, type PhoneJobs } from "../phones/jobs.ts";
import { phoneRegistration, type PhoneRegistry } from "../phones/registry.ts";
import { phoneToolCallProblem } from "../phones/tools.ts";
import { phoneToolCapability } from "../../shared/phone-apps.ts";
import type { RequestAuth } from "../request-auth.ts";
import { responseGone } from "../shared-computers.ts";
import { PASS, type RouteContext, type RouteHandler } from "./table.ts";

const SELF_ONLY = "Only a paired phone can register its apps, and only for itself.";
/** What a job waiting on a phone that was just removed answers. */
export const PHONE_ACCESS_CHANGED = "This phone's access changed.";

/** Keyed by what authenticated the request, never by the body or its headers: a Cloud session, or the device the verified companion sidecar vouched for. */
export function phoneKey(auth: RequestAuth): string | null {
  if (auth.kind === "session") return auth.session.cookieOnly ? null : `session:${auth.session.id}`;
  return auth.companionDevice ? `companion:${auth.companionDevice}` : null;
}

/** Long polls are held open on purpose, so the idle-timeout check exempts them. */
export function isLongPollPath(path: string): boolean {
  // A person-queued send holds its answer until the phone reports back, like the job poll does.
  return path.startsWith("/api/shared-computers/") || path === "/api/phones/self/jobs" || /^\/api\/phones\/[^/]+\/jobs$/.test(path);
}

export interface PhoneRouteDeps {
  registry: PhoneRegistry;
  jobs: PhoneJobs;
  /** The owner this phone belongs to, or null when phones are not offered here (team Cloud, hosted workspace, guest session). */
  owner: (auth: RequestAuth) => string | null;
  isAdmin: (auth: RequestAuth) => boolean;
  live: (auth: RequestAuth) => boolean;
}

export function createPhoneRoutes(deps: PhoneRouteDeps): RouteHandler {
  const { registry, jobs } = deps;
  const removePhone = (key: string, block = false) => {
    try { return registry.remove(key, { block }); }
    finally { jobs.drop(key, PHONE_ACCESS_CHANGED); }
  };
  return async ({ req, res, path, method, auth, json, readBody }: RouteContext): Promise<typeof PASS | void> => {
    if (path !== "/api/phones" && !path.startsWith("/api/phones/")) return PASS;
    res.setHeader("Cache-Control", "no-store");

    if (path === "/api/phones" && method === "GET") {
      if (!deps.isAdmin(auth)) return json(res, 403, userError("serverError.phone.list"));
      return json(res, 200, { phones: registry.list(deps.owner(auth), (key) => jobs.busy(key)) });
    }

    if (path === "/api/phones/self" || path.startsWith("/api/phones/self/")) {
      if (!deps.live(auth)) return json(res, 401, { error: "Session expired" });
      const key = phoneKey(auth);
      const owner = deps.owner(auth);
      if (!key || !owner) return json(res, 403, { error: SELF_ONLY });
      registry.seen(key);
      if (path === "/api/phones/self") {
        if (method === "PUT") {
          if (!/^application\/json\b/i.test(String(req.headers["content-type"] ?? ""))) return json(res, 415, { error: "JSON required" });
          const parsed = phoneRegistration.safeParse(await readBody(req, 16_384));
          if (!deps.live(auth)) return json(res, 401, { error: "Session expired" });
          if (!parsed.success) return json(res, 400, { error: "Invalid phone registration" });
          registry.register(key, owner, parsed.data);
          const [phone] = registry.list(owner, (k) => jobs.busy(k)).filter((p) => p.key === key);
          return json(res, 200, { phone });
        }
        if (method === "GET") return json(res, 200, { phone: registry.list(owner, (k) => jobs.busy(k)).find((p) => p.key === key) ?? null });
        if (method === "DELETE") {
          const removed = removePhone(key);
          return json(res, 200, { removed });
        }
      }
      if (path === "/api/phones/self/jobs" && method === "GET") {
        if (!registry.get(key)) return json(res, 404, { error: "Register this phone first" });
        const job = await jobs.poll(key, responseGone(res));
        if (!deps.live(auth)) return json(res, 401, { error: "Session expired" });
        return json(res, 200, { job });
      }
      const act = /^\/api\/phones\/self\/jobs\/([\w-]+)\/(lease|result)$/.exec(path);
      if (act && method === "POST") {
        const [, id, action] = act;
        if (action === "lease") return json(res, 200, { active: jobs.lease(key, id!) });
        if (!/^application\/json\b/i.test(String(req.headers["content-type"] ?? ""))) return json(res, 415, { error: "JSON required" });
        const outcome = phoneJobOutcome.safeParse(await readBody(req, 1_000_000));
        if (!outcome.success) return json(res, 400, { error: "Send { ok: true, result } or { ok: false, error, code? }." });
        jobs.complete(key, id!, outcome.data);
        return json(res, 200, { ok: true });
      }
      return json(res, 404, { error: "not found" });
    }

    // A person queues a send on their own paired phone: POST /api/phones/:key/jobs { tool, arguments }.
    // The phone's `messages` grant is the only gate — there is no bot and no turn behind this call.
    const queued = /^\/api\/phones\/([^/]+)\/jobs$/.exec(path);
    if (queued && method === "POST") {
      if (!deps.live(auth)) return json(res, 401, { error: "Session expired" });
      // The phone's own sidecar authenticates as the device; a device never queues jobs for itself.
      if (auth.kind === "loopback" && auth.companionDevice) return json(res, 403, { error: "A paired phone cannot queue jobs for itself." });
      if (!deps.isAdmin(auth)) return json(res, 403, userError("serverError.phone.list"));
      const owner = deps.owner(auth);
      if (!owner) return json(res, 403, { error: "Phones are not offered here." });
      const key = decodeURIComponent(queued[1]!);
      const phone = registry.get(key);
      if (!phone) return json(res, 404, { error: "No such phone." });
      if (phone.owner !== owner) return json(res, 403, { error: "This phone belongs to someone else." });
      if (!/^application\/json\b/i.test(String(req.headers["content-type"] ?? ""))) return json(res, 415, { error: "JSON required" });
      const body = await readBody(req, 16_384);
      if (!deps.live(auth)) return json(res, 401, { error: "Session expired" });
      const tool = body?.tool;
      if (tool !== "PHONE_SEND_MESSAGE" && tool !== "PHONE_SEND_WHATSAPP") {
        return json(res, 400, { error: "Only PHONE_SEND_MESSAGE and PHONE_SEND_WHATSAPP can be queued here." });
      }
      const problem = phoneToolCallProblem(tool, body?.arguments);
      if (problem) return json(res, 400, { error: problem });
      // The target is the path's phone; a `phone` argument inside is dropped, never honored.
      const { phone: _named, ...jobArgs } = body.arguments as Record<string, unknown>;
      if (!phone.registration.capabilities[phoneToolCapability(tool)]) {
        return json(res, 409, { error: `${phone.registration.name} does not allow Messages.` });
      }
      if (!registry.online(key)) {
        return json(res, 409, { error: `${phone.registration.name} is offline. Open the Whilo app on it.` });
      }
      const outcome = await jobs.request(key, tool, jobArgs, {
        active: () => deps.live(auth),
        timeoutMs: PHONE_SEND_TIMEOUT_MS,
        offlineText: `${phone.registration.name} is offline. Open the Whilo app on it.`,
        online: () => registry.online(key),
      });
      if (outcome.ok) registry.used(key);
      return json(res, 200, outcome.ok
        ? { ok: true, result: outcome.result }
        : { ok: false, error: outcome.error, ...(outcome.code ? { code: outcome.code } : {}) });
    }

    const one = /^\/api\/phones\/([^/]+)$/.exec(path);
    if (one && method === "DELETE") {
      if (!deps.isAdmin(auth)) return json(res, 403, userError("serverError.phone.remove"));
      // Removed on the computer: its waiting jobs fail and the key stays refused, so the phone must pair again.
      const key = decodeURIComponent(one[1]!);
      const removed = removePhone(key, true);
      return json(res, 200, { removed });
    }
    return json(res, 404, { error: "not found" });
  };
}
