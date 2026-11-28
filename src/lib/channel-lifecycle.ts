// The three ways a person leaves a channel, and the guard in front of deleting one. Ported from
// agentes-chat's leave/archive/delete dialogs, on Whilo's channel shape: a room that anyone may rejoin on their
// own leaves with an undo window, and one they cannot get back in — or that they own — asks first.

import { accessOf } from "@/lib/channel-access";

/** How long a leave can be taken back, while its toast is still on screen. */
export const UNDO_WINDOW_MS = 8000;

/** `undo`: leave now, offer to take it back. `confirm`: ask before leaving. `immediate`: nothing to leave. */
export type LeaveKind = "immediate" | "confirm" | "undo";

/** A channel as the leave decision reads it: its access mode and roles, whether this person is in it, and whether
 * they own it. */
export interface LeaveChannel {
  accessMode?: string;
  audienceRoleIds?: readonly string[];
  isMember?: boolean;
  isOwner?: boolean;
}

/**
 * The flow leaving this channel takes. A channel the person already is not in has nothing to undo. An owner's
 * channel would lose its only administrator, and a channel they cannot rejoin on their own cannot be taken back
 * by an undo toast — both ask first. Only a channel anyone may rejoin leaves with the undo window.
 */
export function leaveKindFor(channel: LeaveChannel): LeaveKind {
  if (channel.isMember === false) return "immediate";
  if (channel.isOwner === true) return "confirm";
  return accessOf(channel).mode === "public" ? "undo" : "confirm";
}

/** Whether a leave made at `at` can still be taken back at `now`. The window is inclusive at its edge, so a toast
 * drawn for exactly its last millisecond still works, and never before the leave happened. */
export function canUndoLeave(leaving: { at: number }, now: number, windowMs: number = UNDO_WINDOW_MS): boolean {
  const elapsed = now - leaving.at;
  return elapsed >= 0 && elapsed <= windowMs;
}

/** Why a delete did not go through, when it did not. */
export type DeleteRefusal = "blank" | "notOwner" | "mismatch";

export type DeleteCheck = { ok: true } | { ok: false; reason: DeleteRefusal };

/**
 * Whether the typed name unlocks delete. Nothing typed is its own refusal (the field is still empty, not wrong);
 * after that only an owner may delete, and the name must match exactly, case and spacing included, so a near-miss
 * cannot destroy a channel by accident.
 */
export function canDeleteChannel(input: { typed: string; name: string; isOwner: boolean }): DeleteCheck {
  if (!input.typed.trim()) return { ok: false, reason: "blank" };
  if (!input.isOwner) return { ok: false, reason: "notOwner" };
  if (input.typed !== input.name) return { ok: false, reason: "mismatch" };
  return { ok: true };
}

/** A channel in the archive list. */
export interface ArchivedItem {
  groupId: string;
  name: string;
  archivedAt: number;
}

/** The archive, most recently archived first, optionally narrowed to the names that contain `query`. */
export function restorableArchived(items: readonly ArchivedItem[], query?: string): ArchivedItem[] {
  const needle = query?.trim().toLowerCase() ?? "";
  return items
    .filter((item) => !needle || item.name.toLowerCase().includes(needle))
    .map((item, index) => ({ item, index }))
    .sort((a, b) => b.item.archivedAt - a.item.archivedAt || a.index - b.index)
    .map((entry) => entry.item);
}

/** The undo window as the plain number of seconds, so the caller's locale string holds the only words. */
export function undoWindowLabel(windowMs: number = UNDO_WINDOW_MS): string {
  return String(Math.round(windowMs / 1000));
}