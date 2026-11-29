import { useCallback, useMemo, useState } from "react";

import { api } from "@/state/api";
import { useStore, type Action, type Bot, type BotAnnouncement, type Message, type Task } from "@/state/store";
import { t } from "@/lib/i18n";
import {
  canBranchIntoSideThread,
  mainSideThreadId,
  sideThreadSeed,
  sideThreadsOf,
  sortSideThreads,
  viewingSideThread,
} from "@/lib/side-threads";
import type { SideThreadOpenResponse } from "../../../shared/wire";

export interface SideThreadsModel {
  /** The bot's main thread id, for "back to main" navigation. */
  mainThreadId: string | undefined;
  /** Side threads (every task but the main one), attention first. */
  threads: Task[];
  /** The thread the bot is showing right now. */
  activeThreadId: string;
  viewingSide: boolean;
  /** The side thread on screen, when `viewingSide`. */
  activeSideThread: Task | undefined;
  open(threadId: string): void;
  backToMain(): void;
  newSideThread(): void;
  /** Branch a message into a new side thread; resolves to its thread id. */
  branch(message: Message): Promise<string | null>;
  canBranch(message: Message): boolean;
  branching: boolean;
}

/** Everything a side-threads surface needs for one bot, on the store's own
 * task/thread actions plus the two calls the server already serves:
 * `POST /api/bots/:id/tasks` (`select: false` keeps the person's thread) and
 * `POST /api/bots/:id/messages` with the new `threadId` (the `send` action). */
export function useSideThreads(bot: Bot | undefined): SideThreadsModel {
  const { dispatch } = useStore();
  const [branching, setBranching] = useState(false);

  const threads = useMemo(() => (bot ? sortSideThreads(sideThreadsOf(bot)) : []), [bot]);
  const mainThreadId = bot ? mainSideThreadId(bot) : undefined;
  const viewingSide = viewingSideThread(bot);
  const activeSideThread = viewingSide ? bot?.tasks?.find((task) => task.threadId === bot.threadId) : undefined;

  const open = useCallback(
    (threadId: string) => {
      if (bot) dispatch({ type: "switchTask", botId: bot.id, threadId });
    },
    [bot, dispatch],
  );

  const backToMain = useCallback(() => {
    if (bot && mainThreadId) dispatch({ type: "switchTask", botId: bot.id, threadId: mainThreadId });
  }, [bot, mainThreadId, dispatch]);

  const newSideThread = useCallback(() => {
    if (!bot) return;
    // select stays on: a fresh side thread with no seed is the person's next
    // conversation, so it becomes the shown one like "New thread" does.
    dispatch({ type: "newTask", botId: bot.id } satisfies Action);
  }, [bot, dispatch]);

  const remote = typeof window !== "undefined" && window.ogb?.remoteClient?.active === true;
  const canBranch = useCallback(
    (message: Message) => Boolean(bot) && canBranchIntoSideThread(message, { remote }),
    [bot, remote],
  );

  const branch = useCallback(
    async (message: Message): Promise<string | null> => {
      if (!bot || branching || !canBranch(message)) return null;
      const { title, seed } = sideThreadSeed(message, bot.name, t("chat.you"));
      setBranching(true);
      try {
        const created = await api<SideThreadOpenResponse>(`/api/bots/${bot.id}/tasks`, {
          method: "POST",
          body: JSON.stringify({ title: title || undefined, select: false }),
        });
        // The server broadcasts the same bot frame; dispatching it too keeps
        // the new row visible before the stream lands.
        dispatch({ type: "botPatched", bot: created.bot as unknown as BotAnnouncement });
        const threadId = created.task.threadId;
        if (seed.trim()) {
          dispatch({ type: "send", botId: bot.id, text: seed, threadId } satisfies Action);
        }
        return threadId;
      } catch {
        return null;
      } finally {
        setBranching(false);
      }
    },
    [bot, branching, canBranch, dispatch],
  );

  return {
    mainThreadId,
    threads,
    activeThreadId: bot?.threadId ?? "",
    viewingSide,
    activeSideThread,
    open,
    backToMain,
    newSideThread,
    branch,
    canBranch,
    branching,
  };
}

/** The `task` slot `useBotMessageMenu`/`userMessageMenu` already take, filled
 * with "branch this message into a side thread" for one-to-one chats. */
export function sideThreadBranchTask(
  model: Pick<SideThreadsModel, "branch" | "canBranch" | "branching">,
  message: Message,
): { onStart: () => void; hint?: string } | undefined {
  if (!model.canBranch(message)) return undefined;
  return {
    hint: t("st.branchHint"),
    onStart: () => {
      void model.branch(message);
    },
  };
}
