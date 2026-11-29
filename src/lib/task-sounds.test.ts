// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import {
  ACTION_SOUNDS_KEY,
  TASK_SOUND_KEY,
  actionSoundsEnabled,
  doneChimeAllowed,
  playDoneChime,
  playSendCue,
  setActionSounds,
  setTaskSound,
  taskSoundEnabled,
} from "./task-sounds";
import { setNoticeChoice } from "./notice-prefs";

beforeEach(() => {
  globalThis.localStorage?.clear();
});

describe("sound preferences", () => {
  it("defaults to the reference behavior: the chime on, action sounds off", () => {
    expect(taskSoundEnabled()).toBe(true);
    expect(actionSoundsEnabled()).toBe(false);
    expect(doneChimeAllowed()).toBe(true);
  });

  it("persists the chime switch and previews it when turned on", () => {
    setTaskSound(false);
    expect(taskSoundEnabled()).toBe(false);
    expect(globalThis.localStorage.getItem(TASK_SOUND_KEY)).toBe("0");
    expect(doneChimeAllowed()).toBe(false);

    setTaskSound(true);
    expect(taskSoundEnabled()).toBe(true);
    expect(globalThis.localStorage.getItem(TASK_SOUND_KEY)).toBe("1");
  });

  it("keeps action sounds off until turned on", () => {
    setActionSounds(true);
    expect(actionSoundsEnabled()).toBe(true);
    expect(globalThis.localStorage.getItem(ACTION_SOUNDS_KEY)).toBe("1");

    setActionSounds(false);
    expect(actionSoundsEnabled()).toBe(false);
    expect(globalThis.localStorage.getItem(ACTION_SOUNDS_KEY)).toBe("0");
  });

  it("follows the replies notice category for the chime", () => {
    setNoticeChoice("replies", false);
    expect(doneChimeAllowed()).toBe(false);
    setNoticeChoice("replies", true);
    expect(doneChimeAllowed()).toBe(true);
  });
});

describe("cues without an AudioContext", () => {
  it("playDoneChime and playSendCue are safe to call", () => {
    expect(() => playDoneChime()).not.toThrow();
    setActionSounds(true);
    expect(() => playSendCue()).not.toThrow();
  });
});
