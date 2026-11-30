// @vitest-environment happy-dom
// The dots Agenda surface places every routine on the calendar: week grid of
// day cells, a day view grouped by hour, the Next up rail and a mini month
// calendar — all from the store's routines and runs. These mount the real page
// against the real store context and prove the grid, the empty and error states.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { initialState, StoreContext, type AppState } from "@/state/store";
import type { Routine, RoutineRun } from "@/lib/routines";
import { DotsAgendaPage } from "./AgendaPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
const dispatch = vi.fn();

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
    children: createElement(DotsAgendaPage),
  }));
});

const view = () => document.querySelector("[data-agenda-view]")?.getAttribute("data-agenda-view");

beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  dispatch.mockClear();
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

describe("dots AgendaPage", () => {
  it("renders the week grid with the routine's runs and its next occurrence", async () => {
    await mount({ routines: [routine()], routineRuns: [run()] });
    expect(view()).toBe("week");
    expect(document.body.textContent).toContain("Agenda");
    expect(document.body.textContent).toContain("Morning brief");
    expect(document.body.textContent).toContain("Next up");
    expect(document.body.textContent).toContain("Month calendar");
    // Seven day cells in the week grid, plus the seven mini-calendar days.
    expect(document.querySelectorAll("[data-agenda-view='week'] > ol > li")).toHaveLength(7);
  });

  it("switches to the hour-grouped day view when a day is opened", async () => {
    await mount({ routines: [routine()], routineRuns: [] });
    // Today's cell is the one marked aria-current; past days only show recorded runs.
    const day = document.querySelector<HTMLButtonElement>("[data-agenda-view='week'] li[aria-current='date'] h3 button");
    expect(day).toBeTruthy();
    await act(async () => { day!.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(view()).toBe("day");
    // Today's remaining runs depend on the clock; a passed 09:00 slot leaves the honest empty note.
    expect(document.body.textContent).toMatch(/Morning brief|Nothing on this day/);
  });

  it("shows the empty state with a create call to action", async () => {
    await mount({ routines: [], routineRuns: [] });
    expect(document.body.textContent).toContain("Schedule your first routine");
    const cta = Array.from(document.querySelectorAll("button")).find((button) => button.textContent?.includes("New routine"));
    expect(cta).toBeTruthy();
    await act(async () => { cta!.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: "showRoutines" }));
  });

  it("shows the load error instead of the empty pitch", async () => {
    await mount({ routines: [], routineRuns: [], routinesLoadState: "error" });
    expect(document.body.textContent).toContain("Could not load routines.");
    expect(document.body.textContent).not.toContain("Schedule your first routine");
  });
});
