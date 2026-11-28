import type { Message } from "@/state/store";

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

/** Whether a message can become a task: it needs something to say and a channel that keeps tasks. */
export function canStartTask(message: Message, opts: { dm: boolean; remote: boolean }): boolean {
  if (opts.remote || opts.dm) return false;
  return Boolean((message.text ?? "").trim() || message.attachments?.length);
}