import { useEffect, useMemo, useState } from "react";

import { api, useStore } from "@/state/store";
import { t } from "@/lib/i18n";
import type { WireMission } from "../../../shared/wire.ts";
import { MissionsView } from "./MissionsView";
import type { MissionOwnerSource, MissionThreadRef } from "@/lib/missions";

/** Missions: workstreams that group a bot's or room's threads toward one goal.
 * Reads and writes go through /api/missions; the threads a mission names are
 * resolved against the fleet state the shell already holds. */
export function MissionsPage() {
  const { state, dispatch } = useStore();
  const [missions, setMissions] = useState<WireMission[]>([]);
  const [failed, setFailed] = useState(false);

  const reload = () => {
    api<{ missions: WireMission[] }>("/api/missions")
      .then((body) => { setMissions(body.missions); setFailed(false); })
      .catch(() => setFailed(true));
  };
  useEffect(() => { reload(); }, []);

  const owners = useMemo<MissionOwnerSource[]>(() => [
    ...state.bots.filter((bot) => !bot.hidden).map((bot) => ({
      id: bot.id, name: bot.name, kind: "bot" as const, threadId: bot.threadId,
      busy: bot.busy, activity: bot.activity,
      awaiting: bot.awaiting, waitingForTeammates: bot.waitingForTeammates,
      avatar: {
        kind: "bot" as const, name: bot.name, color: bot.color, avatarUrl: bot.avatarUrl,
        avatarCrop: bot.avatarCrop, avatarZoom: bot.avatarZoom,
        avatarFocusX: bot.avatarFocusX, avatarFocusY: bot.avatarFocusY,
        mascotBody: bot.mascotBody, mascotFaceColor: bot.mascotFaceColor,
      },
      tasks: bot.tasks ?? [],
    })),
    ...state.groups.map((group) => ({
      id: group.id, name: group.name, kind: "room" as const, threadId: group.threadId,
      busy: group.working || Boolean(group.busyBotId),
      avatar: { kind: "room" as const, name: group.name },
      tasks: group.tasks ?? [],
    })),
  ], [state.bots, state.groups]);

  const mutate = (request: Promise<unknown>) => {
    request.then(reload).catch(() => setFailed(true));
  };

  const openThread = (ref: MissionThreadRef) => dispatch({ type: "select", id: ref.ownerId });

  return (
    <>
      {failed ? <p className="sr-only" role="alert">{t("missions.error")}</p> : null}
      <MissionsView
        missions={missions}
        owners={owners}
        onOpenThread={openThread}
        onCreate={(draft) => mutate(api("/api/missions", { method: "POST", body: JSON.stringify(draft) }))}
        onSetStatus={(mission, status) => mutate(api(`/api/missions/${mission.id}`, { method: "PATCH", body: JSON.stringify({ status }) }))}
        onDelete={(mission) => mutate(api(`/api/missions/${mission.id}`, { method: "DELETE" }))}
        onLink={(mission, threadId) => mutate(api(`/api/missions/${mission.id}`, { method: "PATCH", body: JSON.stringify({ taskIds: [...mission.taskIds, threadId] }) }))}
        onUnlink={(mission, threadId) => mutate(api(`/api/missions/${mission.id}`, { method: "PATCH", body: JSON.stringify({ taskIds: mission.taskIds.filter((id) => id !== threadId) }) }))}
        onBrowseMarketplace={() => dispatch({ type: "showSurface", surface: "marketplace" })}
      />
    </>
  );
}
