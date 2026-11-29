import type { BotAvatarCrop, MascotFaceColor } from "../../shared/bot-avatar.ts";
import type { BotBodyId } from "../../shared/bot-body.ts";
import type { BotActivity, MausColor, WireAwaitingReply, WireMission } from "../../shared/wire.ts";

/** What a mission owner avatar needs: a bot passes its mascot/image fields
 * through, a room renders initials instead. */
export interface MissionOwnerAvatar {
  kind: "bot" | "room";
  name: string;
  color?: MausColor;
  avatarUrl?: string | null;
  avatarCrop?: BotAvatarCrop;
  avatarZoom?: number;
  avatarFocusX?: number;
  avatarFocusY?: number;
  mascotBody?: BotBodyId | null;
  mascotFaceColor?: MascotFaceColor | null;
}

/** The slice of a bot or room the mission view reads: enough to name a linked
 * thread, say whether it still runs, and draw the owner's avatar. Bots and
 * rooms both fit. */
export interface MissionOwnerSource {
  id: string;
  name: string;
  kind: "bot" | "room";
  /** The owner's main thread; a mission may link it too. */
  threadId: string;
  avatar?: MissionOwnerAvatar;
  /** Owner-level run state, read when a mission links the main thread. */
  busy?: boolean;
  activity?: BotActivity;
  awaiting?: readonly WireAwaitingReply[];
  waitingForTeammates?: boolean;
  tasks?: readonly {
    threadId: string;
    title?: string;
    busy?: boolean;
    working?: boolean;
    activity?: BotActivity;
    awaiting?: readonly WireAwaitingReply[];
    waitingForTeammates?: boolean;
    archivedAt?: number;
    closedBy?: unknown;
  }[];
}

export interface MissionThreadRef {
  threadId: string;
  title: string;
  ownerId: string;
  ownerName: string;
  kind: "bot" | "room";
  /** 1-based position in the mission's taskIds — the order they were linked. */
  step: number;
  running: boolean;
  done: boolean;
  /** A card in the thread waits on the person, with no turn running. */
  waitingOnYou: boolean;
  /** The thread waits on teammate replies. */
  waitingOnTeammates: boolean;
}

export interface MissionProgress {
  /** taskIds that resolved to a live thread. */
  resolved: number;
  running: number;
  done: number;
}

function threadDone(task: { archivedAt?: number; closedBy?: unknown } | undefined, isMain: boolean): boolean {
  if (isMain) return false;
  return task?.archivedAt !== undefined || task?.closedBy !== undefined;
}

/** Resolve a mission's taskIds against the bots and rooms the client already
 * holds; ids of deleted threads drop out rather than render as blanks. */
export function missionThreads(mission: Pick<WireMission, "taskIds">, owners: readonly MissionOwnerSource[]): MissionThreadRef[] {
  const refs: MissionThreadRef[] = [];
  mission.taskIds.forEach((threadId, index) => {
    const step = index + 1;
    for (const owner of owners) {
      if (owner.threadId === threadId) {
        refs.push({
          threadId, title: owner.name, ownerId: owner.id, ownerName: owner.name, kind: owner.kind, step,
          running: Boolean(owner.busy) || owner.activity === "working",
          done: false,
          waitingOnYou: owner.activity === "waiting-on-you",
          waitingOnTeammates: Boolean(owner.waitingForTeammates) || (owner.awaiting?.length ?? 0) > 0,
        });
        return;
      }
      const task = owner.tasks?.find((candidate) => candidate.threadId === threadId);
      if (task) {
        refs.push({
          threadId,
          title: task.title?.trim() || owner.name,
          ownerId: owner.id,
          ownerName: owner.name,
          kind: owner.kind,
          step,
          running: Boolean(task.busy ?? task.working) || task.activity === "working",
          done: threadDone(task, false),
          waitingOnYou: task.activity === "waiting-on-you",
          waitingOnTeammates: Boolean(task.waitingForTeammates) || (task.awaiting?.length ?? 0) > 0,
        });
        return;
      }
    }
  });
  return refs;
}

/** Index into missionThreads() of the step the mission is on: the first thread
 * with live work or a pending ask, else the first unfinished one. -1 when
 * nothing is left to do. */
export function missionCurrentIndex(mission: Pick<WireMission, "taskIds">, owners: readonly MissionOwnerSource[]): number {
  const threads = missionThreads(mission, owners);
  const live = threads.findIndex((thread) => !thread.done && (thread.running || thread.waitingOnYou || thread.waitingOnTeammates));
  if (live >= 0) return live;
  return threads.findIndex((thread) => !thread.done);
}

export type MissionOnboardingSegment = "work" | "personal";

/** The onboarding segment the create form read once, if the shell stored one.
 * Read-only: nothing here writes it. */
export function missionOnboardingSegment(): MissionOnboardingSegment | null {
  try {
    const value = globalThis.localStorage?.getItem("whilo-onboarding-segment");
    return value === "work" || value === "personal" ? value : null;
  } catch {
    return null;
  }
}

export function missionProgress(mission: Pick<WireMission, "taskIds">, owners: readonly MissionOwnerSource[]): MissionProgress {
  const threads = missionThreads(mission, owners);
  return {
    resolved: threads.length,
    running: threads.filter((thread) => thread.running && !thread.done).length,
    done: threads.filter((thread) => thread.done).length,
  };
}

export interface MissionSections {
  active: WireMission[];
  blocked: WireMission[];
  done: WireMission[];
}

/** Group for the page's sections; each list keeps the order it was given
 * (the server sorts missionList by updatedAt). */
export function missionSections(missions: readonly WireMission[]): MissionSections {
  const sections: MissionSections = { active: [], blocked: [], done: [] };
  for (const mission of missions) sections[mission.status].push(mission);
  return sections;
}
