export type OnboardingSegment = "work" | "personal" | "later";

const SEGMENT_KEY = "whilo-onboarding-segment";

function storage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

/** The fork's answer: "work" or "personal" once picked, "later" when the person skipped it. */
export function readOnboardingSegment(): OnboardingSegment | null {
  try {
    const value = storage()?.getItem(SEGMENT_KEY);
    return value === "work" || value === "personal" || value === "later" ? value : null;
  } catch {
    return null;
  }
}

export function saveOnboardingSegment(segment: OnboardingSegment): void {
  try {
    storage()?.setItem(SEGMENT_KEY, segment);
  } catch {
  }
}

const PET_KEY = "whilo-onboarding-pet";

/** The pet the fork's one-click create made, so the first-value card can find it after the welcome closes. */
export function readOnboardingPet(): string | null {
  try {
    const value = storage()?.getItem(PET_KEY);
    return value?.trim() ? value : null;
  } catch {
    return null;
  }
}

export function saveOnboardingPet(botId: string): void {
  try {
    storage()?.setItem(PET_KEY, botId);
  } catch {
  }
}
