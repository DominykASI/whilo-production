import { READY_BOTS, readyBot, type ReadyBot, type ReadyBotCategory } from "@/lib/ready-bots";

/** The first-run segment another flow may leave in this browser; absent means no hint. */
export type OnboardingSegment = "work" | "personal";
export const ONBOARDING_SEGMENT_KEY = "whilo-onboarding-segment";

export const TAKEOVER_DONE_KEY = "whilo-first-agent-takeover";
const TAKEOVER_LATER_KEY = "whilo-first-agent-takeover-later";

function store(kind: "local" | "session"): Storage | null {
  try {
    return kind === "local" ? globalThis.localStorage : globalThis.sessionStorage;
  } catch {
    return null;
  }
}

/** "work" or "personal" when the key holds one of those, else undefined (unknown or blocked storage). */
export function onboardingSegment(): OnboardingSegment | undefined {
  try {
    const value = store("local")?.getItem(ONBOARDING_SEGMENT_KEY);
    return value === "work" || value === "personal" ? value : undefined;
  } catch {
    return undefined;
  }
}

const SEGMENT_RANK: Record<OnboardingSegment, readonly ReadyBotCategory[]> = {
  work: ["work", "everyday", "writing", "design", "sales", "personal"],
  personal: ["personal", "everyday", "writing", "design", "work", "sales"],
};
const DEFAULT_RANK: readonly ReadyBotCategory[] = ["everyday", "work", "writing", "design", "sales", "personal"];

/** The starter each segment's fork pre-selects and creates in one click: work gets the growth intern,
 * personal the life assistant. */
export const SEGMENT_PERSONA: Record<OnboardingSegment, string> = { work: "growth", personal: "life" };

/** Every ready-made starter, the segment's own categories first and its persona starter ahead of all (stable
 * within a category). */
export function takeoverTemplates(segment: OnboardingSegment | undefined): ReadyBot[] {
  const rank = segment ? SEGMENT_RANK[segment] : DEFAULT_RANK;
  const persona = segment ? SEGMENT_PERSONA[segment] : undefined;
  const weight = (bot: ReadyBot) => {
    if (bot.id === persona) return -1;
    const at = rank.indexOf(bot.category);
    return at < 0 ? rank.length : at;
  };
  return READY_BOTS.map((bot, index) => ({ bot, index, weight: weight(bot) }))
    .sort((a, b) => a.weight - b.weight || a.index - b.index)
    .map(({ bot }) => bot);
}

/** The starter the takeover leads with, and the name it suggests before the person types: the segment's persona
 * when there is one, else the top of the ranked list. */
export function featuredTemplate(segment: OnboardingSegment | undefined): ReadyBot {
  return (segment ? readyBot(SEGMENT_PERSONA[segment]) : undefined) ?? takeoverTemplates(segment)[0]!;
}

export interface TakeoverFacts {
  connected: boolean;
  hydrated: boolean;
  /** Visible bots (hidden ones do not count). */
  bots: number;
  groups: number;
  remoteClient: boolean;
  /** The first-run welcome is replaying (`welcomeOpen`) or on screen right now. */
  welcomeOpen: boolean;
  welcomeShowing: boolean;
  /** The welcome flow is still due (not finished, not legacy-done): it owns the screen first. */
  welcomePending: boolean;
  appSettingsOpen: boolean;
  touring: boolean;
  dismissed: boolean;
}

/** Zero pets and nothing else owns the screen: the takeover may take over. */
export function takeoverDue(facts: TakeoverFacts): boolean {
  return facts.connected && facts.hydrated && facts.bots === 0 && facts.groups === 0
    && !facts.remoteClient && !facts.welcomeOpen && !facts.welcomeShowing && !facts.welcomePending
    && !facts.appSettingsOpen && !facts.touring && !facts.dismissed;
}

/** Finished once: a created pet makes the count nonzero anyway; this also covers a skipped-then-deleted edge. */
export function takeoverFinished(): boolean {
  return store("local")?.getItem(TAKEOVER_DONE_KEY) === "done";
}

/** "Maybe later" hides the takeover until the next app launch (this window session). */
export function takeoverHiddenNow(): boolean {
  return takeoverFinished() || store("session")?.getItem(TAKEOVER_LATER_KEY) === "1";
}

export function dismissTakeoverForSession(): void {
  try {
    store("session")?.setItem(TAKEOVER_LATER_KEY, "1");
  } catch {
  }
}

export function finishTakeover(): void {
  try {
    store("local")?.setItem(TAKEOVER_DONE_KEY, "done");
  } catch {
  }
}
