// Pins: a channel keeps many, not one. Discord's model — the latest pin shows in the bar under the header and a click
// opens every pin — is what makes a channel usable as a shared workspace: decisions, links and files stay findable
// long after the conversation moved on.
//
// This module is the whole decision surface, kept free of React and of the store so it can be tested exactly as it
// runs. The component and the store both call into it, so the bar, the popover and the toggle can never disagree.

/** A channel nobody curates should not grow an endless pin list; Discord's own ceiling is 50 per channel. */
export const MAX_PINS = 50;

export type PinTarget = { id: string; text?: string; role: "bot" | "user"; from?: { name: string }; kind?: string };

/** The pins a channel holds, newest first, dropping ids that no longer resolve to a message the person can see.
 * Ordering is by the pin list itself: the newest pin the person made sits at the top, so the bar shows what they just
 * pinned rather than the oldest entry that happens to still exist. */
export function pinsOf(pinnedIds: readonly string[] | undefined, messages: readonly PinTarget[]): PinTarget[] {
  if (!pinnedIds?.length) return [];
  const byId = new Map(messages.map((message) => [message.id, message]));
  return pinnedIds
    .map((id) => byId.get(id))
    .filter((message): message is PinTarget => Boolean(message) && message!.kind !== "activity" && message!.kind !== "tool");
}

/** Whether `messageId` is pinned right now. */
export function isPinned(pinnedIds: readonly string[] | undefined, messageId: string): boolean {
  return Boolean(pinnedIds?.includes(messageId));
}

/**
 * The pin list after toggling one message: unpinning removes it wherever it sits; pinning puts it at the front, so it
 * becomes what the bar shows. Pinning a message already pinned is a no-op (not a duplicate), and the list never grows
 * past `MAX_PINS` — the oldest pin falls off, which is the same rule Discord applies.
 */
export function togglePin(pinnedIds: readonly string[] | undefined, messageId: string): string[] {
  const current = pinnedIds ?? [];
  if (current.includes(messageId)) return current.filter((id) => id !== messageId);
  return [messageId, ...current].slice(0, MAX_PINS);
}

/** The one line the bar shows for a pin: its first line of text, collapsed, cut to something that fits a row. */
export function pinPreview(message: PinTarget, limit = 120): string {
  const raw = (message.text ?? "").replace(/\s+/g, " ").trim();
  if (!raw) return "";
  return raw.length > limit ? `${raw.slice(0, limit - 1).trimEnd()}…` : raw;
}

/** Who wrote a pin, in the words the surface uses ("You", the pet's name, or a neutral fallback). */
export function pinAuthor(message: PinTarget, you: string, fallback: string): string {
  if (message.role === "user") return you;
  return message.from?.name?.trim() || fallback;
}

/** Whether the bar has anything to show: at least one pin that still resolves. */
export function hasPins(pins: readonly PinTarget[]): boolean {
  return pins.length > 0;
}