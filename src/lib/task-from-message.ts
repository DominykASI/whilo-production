import type { Message } from "@/state/store";
import { suggestRange, type RangeSelection } from "@/lib/thread-range";

export const TASK_TITLE_CHARS = 80;
export const TASK_SEED_CHARS = 4000;

/** The task title a message deserves: its own first sentence, trimmed to the server's cap. */
export function taskTitleFrom(message: Message): string {
  const text = (message.text ?? "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  const sentence = text.match(/^.{1,120}?[.!?…](?=\s|$)/)?.[0] ?? text;
  const short = sentence.length > TASK_TITLE_CHARS ? `${sentence.slice(0, TASK_TITLE_CHARS - 1).trimEnd()}…` : sentence;
  return short;
}

/**
 * The text a new task starts with: a quotable record of where it came from, so the
 * members answering it know the message they were spun off from instead of an empty task.
 */
export function taskSeedFrom(message: Message, author: string): string {
  const body = (message.text ?? "").trim();
  if (!body) return "";
  const quoted = body.length > TASK_SEED_CHARS ? `${body.slice(0, TASK_SEED_CHARS)}…` : body;
  const said = author ? `${author} said:` : "From the channel:";
  return `${said}\n\n> ${quoted.split("\n").join("\n> ")}\n\n`;
}

/**
 * The text a task starts with when it is spun off a *range* of the channel: every message the person included, in
 * order, each attributed, so the task opens with the whole exchange and not just the message they clicked. The
 * range comes from `suggestRange`, so "start from here" already covers the conversation that follows the click.
 */
export function taskSeedFromRange(
  messages: readonly Message[],
  selection: { ids: readonly string[] } | RangeSelection,
  authorOf: (message: Message) => string,
): string {
  const wanted = "ids" in selection ? new Set(selection.ids) : null;
  const kept = messages.filter((message) => {
    if (!wanted) return true;
    return wanted.has(message.id);
  });
  if (kept.length === 0) return "";
  const lines = kept
    .map((message) => {
      const body = (message.text ?? "").trim();
      if (!body) return "";
      return `**${authorOf(message)}** — ${body}`;
    })
    .filter(Boolean);
  if (lines.length === 0) return "";
  const joined = lines.join("\n\n");
  const quoted = joined.length > TASK_SEED_CHARS ? `${joined.slice(0, TASK_SEED_CHARS)}...` : joined;
  return `From the channel:\n\n${quoted}\n\n`;
}

/** The messages "start a task from here" should carry: the clicked one and the conversation that follows it. */
export function taskRangeFor(messages: readonly Message[], fromId: string): string[] {
  const suggestion = suggestRange(
    messages.map((message) => ({ id: message.id, at: new Date(message.at).toISOString() })),
    fromId,
  );
  return suggestion?.ids ?? [fromId];
}

/** Whether a message can become a task: it needs something to say and a channel that keeps tasks. */
export function canStartTask(message: Message, opts: { dm: boolean; remote: boolean }): boolean {
  if (opts.remote || opts.dm) return false;
  return Boolean((message.text ?? "").trim() || message.attachments?.length);
}