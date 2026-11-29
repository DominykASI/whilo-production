import { api, type Action, type Bot } from "@/state/store";
import { BotCreationDraft } from "@/lib/bot-creation-draft";
import { announceNewBot, startingTemplate, type BotDefaultsAnswer } from "@/lib/new-bot";
import { createConfiguredBot } from "@/lib/create-configured-bot";
import { readyBotTemplate, type ReadyBot } from "@/lib/ready-bots";

/** A ready-made pet made in one click: the person's own New bot defaults with only the starter's role filled in —
 * the same template NewBotDialog applies for `readyBotId`, minus the review step the caller replaces. */
export async function createReadyBot(ready: ReadyBot, name: string, dispatch: (action: Action) => void, showThreads: boolean): Promise<Bot> {
  const answer = await api<BotDefaultsAnswer>("/api/bot-defaults");
  const template = readyBotTemplate(startingTemplate(answer, true), ready);
  template.profile.name = name.trim() || ready.name;
  const draft = new BotCreationDraft(template, () => {});
  try {
    const { bot, warnings } = await createConfiguredBot(draft);
    announceNewBot(dispatch, bot, warnings, { showThreads, source: "template", role: ready.id });
    return bot;
  } finally {
    draft.dispose();
  }
}
