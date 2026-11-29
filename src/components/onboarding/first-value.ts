export interface FirstValueBot {
  messages: readonly { role: string }[];
}

export interface FirstValueFlags {
  /** The guided task was sent or waved off: the task stage never returns. */
  taskDone: boolean;
  /** The share card was shared or dismissed: the done stage never returns. */
  doneSeen: boolean;
}

export type FirstValueStage = "task" | "done";

/** Which card the first-value moment shows for the onboarding pet, if any: the guided task until the pet has
 * answered once, then the share card once. */
export function firstValueStage(bot: FirstValueBot, flags: FirstValueFlags): FirstValueStage | null {
  const replied = bot.messages.some((message) => message.role === "bot");
  if (!replied) return flags.taskDone ? null : "task";
  return flags.doneSeen ? null : "done";
}
