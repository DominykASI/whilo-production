// @vitest-environment happy-dom
// The dots Workflows surface lists every automation as a workflow, draws the
// selected one's node diagram and keeps its run history — all from the store's
// routines, webhooks and runs. These mount the real page against the real store
// context and prove the list, the diagram and the empty state.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { initialState, StoreContext, type AppState } from "@/state/store";
import type { Routine, RoutineRun } from "@/lib/routines";
import { WorkflowsPage } from "./WorkflowsPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
const dispatch = vi.fn();

const bot = (id: string, name: string) => ({ id, name, messages: [] }) as unknown as AppState["bots"][number];

const routine = (over: Partial<Routine> = {}): Routine => ({
  id: "r-1",
  name: "Morning brief",
  prompt: "Summarize the inbox",
  target: "bot",
  botId: "b-1",
  runOn: "maus",
  enabled: true,
  schedule: { type: "daily", time: "09:00", weekdays: [1, 2, 3, 4, 5] },
  durationMinutes: 10,
  nextRunAt: Date.now() + 3_600_000,
  createdAt: 1,
  updatedAt: 1,
  ...over,
});

const run = (over: Partial<RoutineRun> = {}): RoutineRun => ({
  id: "run-1",
  routineId: "r-1",
  routineName: "Morning brief",
  target: "bot",
  botId: "b-1",
  runOn: "maus",
  scheduledFor: Date.now() - 3_600_000,
  status: "completed",
  manual: false,
  triggerSource: "schedule",
  createdAt: Date.now() - 3_600_000,
  finishedAt: Date.now() - 3_500_000,
  output: "Three new emails need a reply.",
  ...over,
});

const mount = (state: Partial<AppState>) => act(async () => {
  root.render(createElement(StoreContext.Provider, {
    value: {
      state: { ...initialState, hydrated: true as const, routinesLoadState: "ready" as const, ...state } as AppState,
      dispatch,
      flushBotPatches: vi.fn(),
      refreshInstances: vi.fn(),
      refreshModels: vi.fn(),
    } as never,
    children: createElement(WorkflowsPage),
  }));
});

const rows = () => Array.from(document.querySelectorAll<HTMLElement>("[data-dwf-workflow]"));
const nodes = () => Array.from(document.querySelectorAll<HTMLElement>("[data-dwf-node]"));

beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  dispatch.mockClear();
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

describe("dots WorkflowsPage", () => {
  it("lists routines as workflows with their status and opens the diagram", async () => {
    await mount({ bots: [bot("b-1", "Scout")], routines: [routine()], routineRuns: [run()] });
    expect(rows()).toHaveLength(1);
    expect(document.body.textContent).toContain("Morning brief");
    // The diagram draws trigger → agent → output for the selected workflow.
    const ids = nodes().map((node) => node.dataset.dwfNode);
    expect(ids).toEqual(["trigger", "agent", "output"]);
    expect(document.body.textContent).toContain("Run history");
    expect(document.body.textContent).toContain("Three new emails need a reply.");
  });

  it("adds a checks node for a routine that checks before it runs", async () => {
    await mount({ bots: [bot("b-1", "Scout")], routines: [routine({ checks: ["calendar", "mail"] })], routineRuns: [] });
    const ids = nodes().map((node) => node.dataset.dwfNode);
    expect(ids).toEqual(["trigger", "checks", "agent", "output"]);
  });

  it("shows the empty state with a create call to action", async () => {
    await mount({ bots: [bot("b-1", "Scout")], routines: [], routineRuns: [] });
    expect(document.body.textContent).toContain("No workflows yet");
    const cta = Array.from(document.querySelectorAll("button")).find((button) => button.textContent?.includes("Create a workflow"));
    expect(cta).toBeTruthy();
    await act(async () => { cta!.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(document.querySelector('[role="dialog"]')).toBeTruthy();
  });
});
