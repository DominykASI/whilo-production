// Records the chat on screen into the Back/Forward history and answers ⌘[/⌘] (Alt+←/→ elsewhere)
// plus the mouse side buttons. One instance per window, kept in a ref: the history is navigation
// state, not render state.
import { useEffect, useRef } from "react";
import { chatHistoryShortcut, createChatHistory, type ChatHistoryEntry } from "@/lib/chat-history";
import { isMacPlatform } from "@/lib/keyboard-shortcuts";
import type { AppState } from "@/state/store";
import { useStoreRef } from "@/state/store-ref";

function chatEntryOf(state: AppState): ChatHistoryEntry | null {
  if (state.activeView !== "chat") return null;
  const id = state.selectedId;
  if (state.bots.some((bot) => bot.id === id)) return { kind: "bot", id };
  if (state.groups.some((group) => group.id === id)) return { kind: "group", id };
  return null;
}

function chatEntryExists(state: AppState, entry: ChatHistoryEntry): boolean {
  return entry.kind === "bot"
    ? state.bots.some((bot) => bot.id === entry.id)
    : state.groups.some((group) => group.id === entry.id);
}

export function useChatHistory(state: AppState): void {
  const store = useStoreRef();
  const historyRef = useRef<ReturnType<typeof createChatHistory> | null>(null);
  historyRef.current ??= createChatHistory((entry) => chatEntryExists(store.state(), entry));
  const history = historyRef.current;
  /** The history index Back or Forward is opening; the chat records it when it lands. */
  const pendingTarget = useRef<number | null>(null);
  const entry = chatEntryOf(state);
  const entryKey = entry ? `${entry.kind}:${entry.id}` : null;

  useEffect(() => {
    const current = chatEntryOf(store.state());
    if (!current) return;
    history.record(current, pendingTarget.current);
    pendingTarget.current = null;
  }, [history, entryKey, store]);

  useEffect(() => {
    const handledElsewhere = (event: Event) =>
      event.defaultPrevented ||
      (event.target instanceof Element &&
        event.target.closest("[role=dialog], [role=alertdialog], [role=menu]") !== null);

    const goInHistory = (offset: 1 | -1) => {
      const index = history.nearest(offset);
      const target = history.entryAt(index);
      if (!target) return;
      pendingTarget.current = index;
      store.dispatch({ type: "select", id: target.id });
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || handledElsewhere(event)) return;
      const command = chatHistoryShortcut(event, isMacPlatform());
      if (!command) return;
      event.preventDefault();
      goInHistory(command === "back" ? -1 : 1);
    };
    const onMouseUp = (event: MouseEvent) => {
      if (handledElsewhere(event)) return;
      if (event.button === 3) goInHistory(-1);
      else if (event.button === 4) goInHistory(1);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [history, store]);
}
