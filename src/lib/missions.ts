import type { WireMission } from "../../shared/wire.ts";

/** The slice of a bot or room the mission view reads: enough to name a linked
 * thread and say whether it still runs. Bots and rooms both fit. */
export interface MissionOwnerSource {
  id: string;
  name: string;
  kind: "bot" | "room";
  /** The owner's main thread; a mission may link it too. */
  threadId: string;
  tasks?: readonly {
    threadId: string;
    title?: string;
    busy?: boolean;
    working?: boolean;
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
  running: boolean;
  done: boolean;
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
  for (const threadId of mission.taskIds) {
    for (const owner of owners) {
      if (owner.threadId === threadId) {
        refs.push({
          threadId, title: owner.name, ownerId: owner.id, ownerName: owner.name, kind: owner.kind,
          running: false, done: false,
        });
        break;
      }
      const task = owner.tasks?.find((candidate) => candidate.threadId === threadId);
      if (task) {
        refs.push({
          threadId,
          title: task.title?.trim() || owner.name,
          ownerId: owner.id,
          ownerName: owner.name,
          kind: owner.kind,
          running: Boolean(task.busy ?? task.working),
          done: threadDone(task, false),
        });
        break;
      }
    }
  }
  return refs;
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
