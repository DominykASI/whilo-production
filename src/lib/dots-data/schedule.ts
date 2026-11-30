// Schedules for the dots Agenda surface: routines and their runs from GET /api/routines.
// `since` returns the recent-runs window the store hydrates with; `from`/`to` page older runs;
// `thread` scopes runs to one conversation.
import type { Routine, RoutineRun } from "@/lib/routines";
import { dotsApi, invalidShape } from "./errors";

export interface RoutinesAnswer {
  routines: Routine[];
  runs: RoutineRun[];
}

export interface RoutinesQuery {
  /** Epoch ms: runs started at or after this. */
  since?: number;
  /** Epoch ms window for older runs (server clamps the span). */
  from?: number;
  to?: number;
  /** Only runs that touched this thread. */
  thread?: string;
}

interface RoutinesResponse {
  routines?: unknown;
  runs?: unknown;
}

export async function fetchRoutines(query: RoutinesQuery = {}): Promise<RoutinesAnswer> {
  const params = new URLSearchParams();
  if (query.since !== undefined) params.set("since", String(query.since));
  if (query.from !== undefined) params.set("from", String(query.from));
  if (query.to !== undefined) params.set("to", String(query.to));
  if (query.thread) params.set("thread", query.thread);
  const suffix = params.size ? `?${params}` : "";
  const answer = await dotsApi<RoutinesResponse>(`/api/routines${suffix}`);
  if (!Array.isArray(answer?.routines) || !Array.isArray(answer?.runs)) throw invalidShape("routines");
  return { routines: answer.routines as Routine[], runs: answer.runs as RoutineRun[] };
}
