import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { WireMission } from "../../../shared/wire.ts";
import { MissionsView } from "./MissionsView";
import type { MissionOwnerSource } from "@/lib/missions";

const owners: MissionOwnerSource[] = [
  { id: "bot-1", name: "Scout", kind: "bot", threadId: "main-1", tasks: [{ threadId: "t-1", title: "Draft plan", busy: true }] },
  { id: "room-1", name: "Launch", kind: "room", threadId: "room-main", tasks: [] },
];

const missions: WireMission[] = [
  { id: "m-1", title: "Ship the launch", goal: "Everything live", status: "active", taskIds: ["t-1"], createdAt: 1, updatedAt: Date.now() },
  { id: "m-2", title: "Retro", status: "done", taskIds: [], createdAt: 1, updatedAt: 1 },
];

describe("MissionsView", () => {
  it("renders missions grouped by status with resolved thread titles", () => {
    const html = renderToStaticMarkup(createElement(MissionsView, { missions, owners }));
    expect(html).toContain("Missions");
    expect(html).toContain("Ship the launch");
    expect(html).toContain("Everything live");
    expect(html).toContain("Retro");
    expect(html).toContain("Active");
    expect(html).toContain("Done");
    expect(html).not.toContain("Draft plan"); // collapsed until opened
  });

  it("shows the empty state without missions", () => {
    const html = renderToStaticMarkup(createElement(MissionsView, { missions: [], owners }));
    expect(html).toContain("No missions yet");
  });
});
