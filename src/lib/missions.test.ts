import { describe, expect, it } from "vitest";

import type { WireMission } from "../../shared/wire.ts";
import { missionProgress, missionSections, missionThreads, type MissionOwnerSource } from "./missions.ts";

const owners: MissionOwnerSource[] = [
  {
    id: "bot-1", name: "Scout", kind: "bot", threadId: "main-1",
    tasks: [
      { threadId: "t-1", title: "Draft plan", busy: true },
      { threadId: "t-2", title: "Old research", archivedAt: 1000 },
    ],
  },
  { id: "room-1", name: "Launch", kind: "room", threadId: "room-main", tasks: [{ threadId: "t-3", title: "Assets", working: true }] },
];

const mission = (over: Partial<WireMission> = {}): WireMission => ({
  id: "m-1", title: "Ship", status: "active", taskIds: ["t-1", "t-2", "t-3", "ghost"], createdAt: 1, updatedAt: 2, ...over,
});

describe("missionThreads", () => {
  it("resolves taskIds to titled threads and drops unknown ids", () => {
    const refs = missionThreads(mission(), owners);
    expect(refs.map((ref) => ref.threadId)).toEqual(["t-1", "t-2", "t-3"]);
    expect(refs[0]).toMatchObject({ title: "Draft plan", ownerName: "Scout", kind: "bot", running: true, done: false });
    expect(refs[1]).toMatchObject({ title: "Old research", done: true });
    expect(refs[2]).toMatchObject({ ownerName: "Launch", kind: "room", running: true });
  });

  it("resolves an owner's main thread to the owner name", () => {
    const refs = missionThreads(mission({ taskIds: ["main-1", "room-main"] }), owners);
    expect(refs).toEqual([
      expect.objectContaining({ threadId: "main-1", title: "Scout", running: false, done: false }),
      expect.objectContaining({ threadId: "room-main", title: "Launch" }),
    ]);
  });
});

describe("missionProgress", () => {
  it("counts resolved, running and done threads", () => {
    expect(missionProgress(mission(), owners)).toEqual({ resolved: 3, running: 2, done: 1 });
  });
});

describe("missionSections", () => {
  it("groups by status keeping order", () => {
    const sections = missionSections([
      mission({ id: "a", status: "done" }),
      mission({ id: "b", status: "active" }),
      mission({ id: "c", status: "blocked" }),
      mission({ id: "d", status: "active" }),
    ]);
    expect(sections.active.map((m) => m.id)).toEqual(["b", "d"]);
    expect(sections.blocked.map((m) => m.id)).toEqual(["c"]);
    expect(sections.done.map((m) => m.id)).toEqual(["a"]);
  });
});
