// What needs the person for the dots surfaces: today's report (GET /api/today),
// the needs-you list (GET /api/needs-you) and the personal inbox (GET /api/inbox).
// Types come from shared/, the same wire shapes the server sends.
import type { NeedsYouItem, TodayReport } from "../../../shared/today.ts";
import type { InboxView } from "../../../shared/inbox.ts";
import { dotsApi, invalidShape } from "./errors";

/** The person's day so far. `since` is their local midnight in epoch ms (or an earlier window start). */
export async function fetchToday(since: number): Promise<TodayReport> {
  const answer = await dotsApi<TodayReport>(`/api/today?since=${encodeURIComponent(String(since))}`);
  if (!answer || typeof answer !== "object" || !Array.isArray(answer.lines) || !Array.isArray(answer.needsYou)) {
    throw invalidShape("today report");
  }
  return answer;
}

export interface NeedsYouAnswer {
  items: NeedsYouItem[];
}

/** Only what needs this person now — approvals excluded by design; each kind has one next action. */
export async function fetchNeedsYou(): Promise<NeedsYouItem[]> {
  const answer = await dotsApi<NeedsYouAnswer>("/api/needs-you");
  if (!answer || !Array.isArray(answer.items)) throw invalidShape("needs-you");
  return answer.items;
}

/** The person's inbox on a team; 404 (DotsDataError "not-found") where there is none. */
export async function fetchInbox(): Promise<InboxView> {
  const answer = await dotsApi<InboxView>("/api/inbox");
  if (!answer || !Array.isArray(answer.rows)) throw invalidShape("inbox");
  return answer;
}
