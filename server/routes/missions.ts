import { z } from "zod";

import { isMissionStatus } from "../../shared/wire.ts";
import { ownerOrAdmin, type RequestAuth } from "../request-auth.ts";
import type { MissionPatch, Store } from "../store.ts";
import { PASS, type RouteHandler } from "./table.ts";

const MISSION_ID = /^\/api\/missions\/([\w-]+)$/;

const createBody = z.object({
  title: z.string().trim().min(1).max(200),
  goal: z.string().trim().max(2000).optional(),
  status: z.string().optional(),
  taskIds: z.array(z.string().max(80)).max(200).optional(),
});

const patchBody = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  goal: z.string().trim().max(2000).nullable().optional(),
  status: z.string().optional(),
  taskIds: z.array(z.string().max(80)).max(200).optional(),
});

export interface MissionRouteDeps {
  store: Pick<Store, "mission" | "missionList" | "createMission" | "patchMission" | "deleteMission">;
}

/** Missions are workspace-level workstreams: anyone signed in reads them; changing one is the owner's or an admin's. */
export function createMissionRoutes(deps: MissionRouteDeps): RouteHandler {
  const writable = (auth: RequestAuth) => ownerOrAdmin(auth);

  const patchOf = (body: z.infer<typeof patchBody>): MissionPatch | { error: string } => {
    const patch: MissionPatch = {};
    if (body.title !== undefined) patch.title = body.title;
    if (body.goal !== undefined) patch.goal = body.goal ?? "";
    if (body.status !== undefined) {
      if (!isMissionStatus(body.status)) return { error: "status must be active, blocked or done" };
      patch.status = body.status;
    }
    if (body.taskIds !== undefined) patch.taskIds = body.taskIds;
    return patch;
  };

  return async ({ req, res, path, method, auth, json, readBody }) => {
    if (path === "/api/missions" && method === "GET") {
      return json(res, 200, { missions: deps.store.missionList() });
    }
    if (path === "/api/missions" && method === "POST") {
      if (!writable(auth)) return json(res, 403, { error: "Only the owner or an admin can change missions." });
      const parsed = createBody.safeParse(await readBody(req));
      if (!parsed.success) return json(res, 400, { error: "A mission needs a title." });
      const { status, ...rest } = parsed.data;
      if (status !== undefined && !isMissionStatus(status)) {
        return json(res, 400, { error: "status must be active, blocked or done" });
      }
      const mission = deps.store.createMission({
        title: rest.title,
        ...(rest.goal !== undefined ? { goal: rest.goal } : {}),
        ...(status !== undefined ? { status } : {}),
        ...(rest.taskIds !== undefined ? { taskIds: rest.taskIds } : {}),
      });
      return mission ? json(res, 201, { mission }) : json(res, 400, { error: "A taskId names no known thread." });
    }
    const m = path.match(MISSION_ID);
    if (!m) return PASS;
    const id = m[1];
    if (method === "GET") {
      const mission = deps.store.mission(id);
      return mission ? json(res, 200, { mission }) : json(res, 404, { error: "no such mission" });
    }
    if (!writable(auth)) return json(res, 403, { error: "Only the owner or an admin can change missions." });
    if (method === "PATCH") {
      const parsed = patchBody.safeParse(await readBody(req));
      if (!parsed.success) return json(res, 400, { error: "Invalid mission patch." });
      const patch = patchOf(parsed.data);
      if ("error" in patch) return json(res, 400, { error: patch.error });
      const mission = deps.store.patchMission(id, patch);
      return mission ? json(res, 200, { mission }) : json(res, 404, { error: "no such mission, or a taskId names no known thread" });
    }
    if (method === "DELETE") {
      return deps.store.deleteMission(id) ? json(res, 200, { ok: true }) : json(res, 404, { error: "no such mission" });
    }
    return PASS;
  };
}
