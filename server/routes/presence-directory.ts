import type { RequestAuth } from "../request-auth.ts";
import { presentAmong, type PresenceSeen } from "../../shared/presence-directory.ts";
import { PASS, type RouteHandler } from "./table.ts";

export interface PresenceDirectoryRouteDeps {
  /** Who is here right now, newest first. */
  present(): PresenceSeen[];
  /** The people a channel may be told about. Never everyone: a member must not learn that someone they cannot see is
   * online. `null` means this caller may not look at anybody here. */
  audience(auth: RequestAuth, groupId: string): string[] | null;
  /** The group's own id namespace is checked by the caller, so an unknown channel answers a 404 rather than an empty
   * list that reads as "nobody is here". */
  known(groupId: string): boolean;
}

const GROUP_ID = /^[\w-]{1,100}$/;

/**
 * GET /api/presence/channel/:groupId: the people in this channel who are here, by member key.
 *
 * Deliberately a directory, not a count: the client draws a dot beside each person it already shows, so the answer is
 * the subset of the channel's audience that is present. Order is newest arrival first, matching the roster.
 */
export function createPresenceDirectoryRoutes(deps: PresenceDirectoryRouteDeps): RouteHandler {
  return async ({ res, path, method, auth, json }) => {
    if (method !== "GET") return PASS;
    const match = /^\/api\/presence\/channel\/([^/]+)$/.exec(path);
    if (!match) return PASS;
    const groupId = decodeURIComponent(match[1] ?? "");
    if (!GROUP_ID.test(groupId)) return json(res, 400, { error: "that is not a channel id" });
    if (!deps.known(groupId)) return json(res, 404, { error: "no such channel" });
    const audience = deps.audience(auth, groupId);
    if (!audience) return json(res, 403, { error: "this channel is not yours to see" });
    return json(res, 200, { present: presentAmong(deps.present(), audience) });
  };
}