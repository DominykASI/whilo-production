// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import {
  dismissTakeoverForSession, featuredTemplate, finishTakeover, onboardingSegment, takeoverDue, takeoverHiddenNow,
  takeoverTemplates, TAKEOVER_DONE_KEY, ONBOARDING_SEGMENT_KEY,
  type TakeoverFacts,
} from "./first-agent";

const facts: TakeoverFacts = {
  connected: true, hydrated: true, bots: 0, groups: 0, remoteClient: false,
  welcomeOpen: false, welcomeShowing: false, welcomePending: false,
  appSettingsOpen: false, touring: false, dismissed: false,
};

describe("takeoverDue", () => {
  it("is due for a connected, hydrated place with zero pets", () => {
    expect(takeoverDue(facts)).toBe(true);
  });
  it.each<[string, Partial<TakeoverFacts>]>([
    ["not connected", { connected: false }],
    ["not hydrated", { hydrated: false }],
    ["has a pet", { bots: 1 }],
    ["has a channel", { groups: 1 }],
    ["remote page", { remoteClient: true }],
    ["welcome replaying", { welcomeOpen: true }],
    ["welcome on screen", { welcomeShowing: true }],
    ["welcome still due", { welcomePending: true }],
    ["settings open", { appSettingsOpen: true }],
    ["tour open", { touring: true }],
    ["dismissed", { dismissed: true }],
  ])("is not due when %s", (_name, patch) => {
    expect(takeoverDue({ ...facts, ...patch })).toBe(false);
  });
});

describe("onboardingSegment", () => {
  beforeEach(() => localStorage.clear());
  it("reads work and personal, ignores anything else", () => {
    expect(onboardingSegment()).toBeUndefined();
    localStorage.setItem(ONBOARDING_SEGMENT_KEY, "work");
    expect(onboardingSegment()).toBe("work");
    localStorage.setItem(ONBOARDING_SEGMENT_KEY, "personal");
    expect(onboardingSegment()).toBe("personal");
    localStorage.setItem(ONBOARDING_SEGMENT_KEY, "sideways");
    expect(onboardingSegment()).toBeUndefined();
  });
});

describe("takeoverTemplates", () => {
  it("leads with the segment's own category", () => {
    expect(takeoverTemplates("work")[0]!.category).toBe("work");
    expect(takeoverTemplates("personal")[0]!.category).toBe("personal");
    expect(takeoverTemplates(undefined).map((bot) => bot.category)).toContain("everyday");
  });
  it("keeps every starter and only reorders", () => {
    expect(takeoverTemplates("work")).toHaveLength(18);
    expect(featuredTemplate("work").id).toBe("growth");
    expect(featuredTemplate("personal").id).toBe("life");
    expect(featuredTemplate(undefined).id).toBe("assistant");
  });
  it("leads each segment with its persona starter", () => {
    expect(takeoverTemplates("work")[0]!.id).toBe("growth");
    expect(takeoverTemplates("personal")[0]!.id).toBe("life");
    expect(takeoverTemplates(undefined)[0]!.id).toBe("assistant");
  });
});

describe("dismissal", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  it("hides for the session on later, forever on finish", () => {
    expect(takeoverHiddenNow()).toBe(false);
    dismissTakeoverForSession();
    expect(takeoverHiddenNow()).toBe(true);
    sessionStorage.clear();
    expect(takeoverHiddenNow()).toBe(false);
    finishTakeover();
    expect(localStorage.getItem(TAKEOVER_DONE_KEY)).toBe("done");
    expect(takeoverHiddenNow()).toBe(true);
  });
});
