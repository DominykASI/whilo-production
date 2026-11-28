import { trialTransition } from "@/lib/funnel-events";

/**
 * Trial transitions, said once. A trial is a plan that runs and then either converts or ends, and the
 * business question is how many of each — but the snapshot is polled every few minutes, so firing on
 * "state is active" would count the same person hundreds of times. The key is the trial's own end date:
 * a second trial (a later `endsAt`) is a new subject, and a restart of the same trial is not.
 *
 * The state as last said is kept locally. Losing it only costs one duplicate on a fresh machine, which
 * is why it can be a plain string rather than anything the server has to keep.
 */
const SEEN = "whilo.trial.transition.v1";

/** The trial states that mean a plan is running. `late` and `ended` are the end of one; `processing` is still running. */
const RUNNING = new Set(["active", "ending", "processing"]);

export interface TrialFacts {
  state: string;
  /** The trial's own identity: a later end date is a different trial. */
  endsAt: number;
  tier?: string;
}

/**
 * Which transition, if any, this snapshot reports. Null when nothing changed, or when the move needs no
 * event: a trial that was never seen running and is already over (the person watched it run on another
 * machine) says `ended` rather than pretending it started here.
 */
export function trialMovement(seen: string | null, facts: TrialFacts): "started" | "converted" | "ended" | null {
  const running = RUNNING.has(facts.state);
  const subject = `${facts.endsAt}`;
  if (!seen) return running ? "started" : null;
  const [seenSubject, seenState] = seen.split(":");
  if (seenSubject !== subject) return running ? "started" : null;
  const wasRunning = RUNNING.has(seenState ?? "");
  if (running && !wasRunning) return "started";
  if (!running && wasRunning) return facts.state === "ended" ? "ended" : null;
  return null;
}

/** The marker to keep: this trial, in this state. */
export function trialMarker(facts: TrialFacts): string {
  return `${facts.endsAt}:${facts.state}`;
}

/** Say the transition and remember it. `read`/`write` are injected so this stays testable without a browser. */
export function noteTrial(
  facts: TrialFacts | null | undefined,
  read: () => string | null = () => globalThis.localStorage?.getItem(SEEN) ?? null,
  write: (value: string) => void = (value) => globalThis.localStorage?.setItem(SEEN, value),
): void {
  if (!facts) return;
  const before = read();
  const movement = trialMovement(before, facts);
  const after = trialMarker(facts);
  if (movement) trialTransition(movement, facts.tier);
  if (after !== before) write(after);
}