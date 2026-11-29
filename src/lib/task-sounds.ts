// Short WebAudio cues, no audio files: a chime when a bot's turn reports "done", and an optional
// tick when the person sends a message. One shared AudioContext, unlocked by the first user
// gesture because browsers suspend it otherwise. Ported from the reference's completion-sound.ts
// and action-sounds.ts; defaults match it: the chime is on, the action tick is off.
import { useSyncExternalStore } from "react";
import { botNoticeAllows } from "./bot-notification-levels";
import { noticeAllowed } from "./notice-categories";
import { noticeChoice } from "./notice-prefs";

export const TASK_SOUND_KEY = "whilo-task-sound";
export const ACTION_SOUNDS_KEY = "whilo-action-sounds";

const CHIME_SECONDS = 0.22;
const SEND_TICK_SECONDS = 0.08;

let taskSession: boolean | undefined;
let actionSession: boolean | undefined;
const listeners = new Set<() => void>();

function storage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

function notify() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  watchStorage();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function onStorage(event: StorageEvent) {
  if (event.key !== TASK_SOUND_KEY && event.key !== ACTION_SOUNDS_KEY && event.key !== null) return;
  if (event.storageArea && event.storageArea !== storage()) return;
  taskSession = undefined;
  actionSession = undefined;
  notify();
}

let watchingStorage = false;
function watchStorage(): void {
  if (watchingStorage || typeof window === "undefined") return;
  watchingStorage = true;
  window.addEventListener("storage", onStorage);
}

/** The completion chime plays until the person turns it off. */
export function taskSoundEnabled(): boolean {
  if (taskSession !== undefined) return taskSession;
  try {
    return storage()?.getItem(TASK_SOUND_KEY) !== "0";
  } catch {
    return true;
  }
}

/** Action sounds stay off until the person turns them on: an update must not start new sounds. */
export function actionSoundsEnabled(): boolean {
  if (actionSession !== undefined) return actionSession;
  try {
    return storage()?.getItem(ACTION_SOUNDS_KEY) === "1";
  } catch {
    return false;
  }
}

function save(key: string, session: "task" | "action", enabled: boolean): void {
  const value = enabled ? "1" : "0";
  try {
    const local = storage();
    local?.setItem(key, value);
    if (local?.getItem(key) === value) {
      if (session === "task") taskSession = undefined;
      else actionSession = undefined;
    } else {
      if (session === "task") taskSession = enabled;
      else actionSession = enabled;
    }
  } catch {
    if (session === "task") taskSession = enabled;
    else actionSession = enabled;
  }
  notify();
}

export function setTaskSound(enabled: boolean): void {
  save(TASK_SOUND_KEY, "task", enabled);
  if (enabled) playDoneChime();
}

export function setActionSounds(enabled: boolean): void {
  save(ACTION_SOUNDS_KEY, "action", enabled);
  if (enabled) playSendCue();
}

export function useTaskSound(): boolean {
  return useSyncExternalStore(subscribe, taskSoundEnabled, () => true);
}

export function useActionSounds(): boolean {
  return useSyncExternalStore(subscribe, actionSoundsEnabled, () => false);
}

let audioContext: AudioContext | undefined;
let armed = false;

function soundContext(): AudioContext | null {
  try {
    audioContext ??= new AudioContext();
    if (audioContext.state === "suspended") void audioContext.resume().catch(() => undefined);
    return audioContext;
  } catch {
    audioContext = undefined;
    return null;
  }
}

/** Browsers start an AudioContext only inside a user gesture; the first pointer or key press unlocks every cue. */
export function startUiSounds(): void {
  if (armed || typeof window === "undefined") return;
  armed = true;
  const unlock = () => {
    soundContext();
  };
  window.addEventListener("pointerdown", unlock, true);
  window.addEventListener("keydown", unlock, true);
}

function tone(
  context: AudioContext,
  at: number,
  from: number,
  to: number,
  seconds: number,
  peak: number,
  type: OscillatorType,
): void {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, at);
  oscillator.frequency.exponentialRampToValueAtTime(to, at + seconds * 0.8);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.addEventListener(
    "ended",
    () => {
      oscillator.disconnect();
      gain.disconnect();
    },
    { once: true },
  );
  oscillator.start(at);
  oscillator.stop(at + seconds);
}

/** The "done" chime's gates: the task-sound switch, the replies notice category, and the agent's own level all apply. */
export function doneChimeAllowed(botId?: string): boolean {
  return (
    taskSoundEnabled() &&
    noticeAllowed(noticeChoice(), "done") &&
    (botId === undefined || botNoticeAllows(botId, "done"))
  );
}

/** The "done" notice's chime. `botId` is the agent that finished; without one the chime is a UI cue and always allowed. */
export function playDoneChime(botId?: string): void {
  if (!doneChimeAllowed(botId)) return;
  const context = soundContext();
  if (!context) return;
  tone(context, context.currentTime, 420, 160, CHIME_SECONDS, 0.16, "sine");
}

/** The send tick, only while action sounds are on. */
export function playSendCue(): void {
  if (!actionSoundsEnabled()) return;
  const context = soundContext();
  if (!context) return;
  tone(context, context.currentTime, 660, 880, SEND_TICK_SECONDS, 0.05, "triangle");
}
