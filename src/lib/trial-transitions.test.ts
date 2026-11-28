import { describe, expect, it, vi } from "vitest";

import { noteTrial, trialMarker, trialMovement } from "./trial-transitions";

const trial = (state: string, endsAt = 1_000, tier = "pro") => ({ state, endsAt, tier });

describe("trialMovement", () => {
  it("starts a trial the person has not seen before", () => {
    expect(trialMovement(null, trial("active"))).toBe("started");
  });

  it("says nothing about a trial already over before the person opened the app", () => {
    expect(trialMovement(null, trial("ended"))).toBeNull();
  });

  it("says nothing when the same running trial is polled again", () => {
    expect(trialMovement(trialMarker(trial("active")), trial("active"))).toBeNull();
  });

  it("does not restart a trial that moved from active to ending", () => {
    expect(trialMovement(trialMarker(trial("active")), trial("ending"))).toBeNull();
  });

  it("ends a trial that was running and is now ended", () => {
    expect(trialMovement(trialMarker(trial("ending")), trial("ended"))).toBe("ended");
  });

  it("treats a later end date as a new trial", () => {
    expect(trialMovement(trialMarker(trial("ended", 1_000)), trial("active", 2_000))).toBe("started");
  });

  it("does not report the same trial twice after a restart", () => {
    expect(trialMovement(trialMarker(trial("ended")), trial("ended"))).toBeNull();
  });
});

describe("noteTrial", () => {
  it("says the transition once and remembers it", () => {
    let stored: string | null = null;
    const read = () => stored;
    const write = (value: string) => { stored = value; };
    const said = vi.spyOn(globalThis, "localStorage", "get").mockReturnValue(undefined as never);

    noteTrial(trial("active"), read, write);
    expect(stored).toBe(trialMarker(trial("active")));
    noteTrial(trial("active"), read, write);
    expect(stored).toBe(trialMarker(trial("active")));
    said.mockRestore();
  });

  it("falls back to localStorage when no reader is given", () => {
    const map = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => void map.set(key, value),
    });
    noteTrial(trial("active"));
    expect(map.size).toBe(1);
    vi.unstubAllGlobals();
  });

  it("says nothing without a trial", () => {
    const write = vi.fn();
    noteTrial(null, () => null, write);
    noteTrial(undefined, () => null, write);
    expect(write).not.toHaveBeenCalled();
  });
});