import { Code, Copy, Eye, Link, ListTodo, Pencil, Pin, PinOff, RefreshCw, Square, Trash2, Volume2 } from "lucide-react";
import { copyText } from "@/lib/copy-text";
import { t } from "@/lib/i18n";
import { togglePin } from "@/lib/channel-pins";
import type { ConfigStatus, Group, Message, useStore } from "@/state/store";
import { ACTION_ICON, type MessageMenuItem } from "@/components/MessageActions";
import { useSpeakAction } from "@/components/SpeakButton";

export type PinAction = { pinned: boolean; onToggle: () => void; hint?: string };
export type TaskAction = { onStart: () => void; hint?: string };
export type LinkAction = { copy: () => void };

function taskItem(task: TaskAction | undefined): MessageMenuItem[] {
  if (!task) return [];
  return [{ key: "start-task", icon: <ListTodo {...ACTION_ICON} />, label: t("chat.startTaskFromMessage"), title: task.hint ?? t("chat.startTaskHint"), onSelect: task.onStart, idleOnly: true }];
}

/** "Copy link to message" — a deep link that reopens this channel scrolled to this row. */
function linkItem(link: LinkAction | undefined): MessageMenuItem[] {
  if (!link) return [];
  return [{ key: "copy-link", icon: <Link {...ACTION_ICON} />, label: t("chat.copyMessageLink"), title: t("chat.copyMessageLinkHint"), onSelect: link.copy }];
}

export function roomPin(group: Group, message: Message, dispatch: ReturnType<typeof useStore>["dispatch"]): PinAction | undefined {
  if (window.ogb?.remoteClient?.active) return undefined;
  const list = group.pinnedMessageIds?.length ? group.pinnedMessageIds : (group.pinnedMessageId ? [group.pinnedMessageId] : []);
  const pinned = list.includes(message.id);
  return {
    pinned,
    hint: t("room.pinHint"),
    onToggle: () => {
      const next = togglePin(list, message.id);
      dispatch({ type: "patchGroup", groupId: group.id, patch: { pinnedMessageIds: next, pinnedMessageId: next[0] ?? "" } });
    },
  };
}

function pinItem(pin: PinAction | undefined): MessageMenuItem[] {
  if (!pin) return [];
  return [{
    key: "pin",
    icon: pin.pinned ? <PinOff {...ACTION_ICON} /> : <Pin {...ACTION_ICON} />,
    label: pin.pinned ? t("chat.unpinMessage") : t("chat.pinMessage"),
    title: pin.pinned ? t("chat.unpinHint") : pin.hint ?? t("chat.pinHint"),
    onSelect: pin.onToggle,
  }];
}

function idItem(messageId: string): MessageMenuItem {
  return { key: "copy-id", icon: <Copy {...ACTION_ICON} />, label: t("chat.copyMessageId"), onSelect: () => { void copyText(messageId); } };
}

export function useBotMessageMenu({
  text,
  botId,
  messageId,
  voiceId,
  tts,
  localVoice,
  canSpeak,
  viewRaw,
  onToggleRaw,
  onRegenerate,
  pin,
  task,
  link,
}: {
  text: string;
  botId?: string;
  messageId: string;
  voiceId?: string;
  tts: ConfigStatus["tts"];
  localVoice: boolean;
  canSpeak: boolean;
  viewRaw: boolean;
  onToggleRaw: () => void;
  onRegenerate?: () => void;
  pin?: PinAction;
  task?: TaskAction;
  link?: LinkAction;
}): MessageMenuItem[] {
  const speak = useSpeakAction({ text, botId, messageId, voiceId, tts, localVoice });
  const items: MessageMenuItem[] = [];
  if (canSpeak && text) {
    items.push({
      key: "speak",
      icon: speak.mine ? <Square {...ACTION_ICON} /> : <Volume2 {...ACTION_ICON} />,
      label: speak.mine ? t("chat.speak.stop") : t("chat.speak.read"),
      title: speak.label,
      disabled: !speak.ready,
      onSelect: speak.toggle,
    });
  }
  if (text) {
    items.push({
      key: "raw",
      icon: viewRaw ? <Eye {...ACTION_ICON} /> : <Code {...ACTION_ICON} />,
      label: t(viewRaw ? "chat.showRenderedMarkdown" : "chat.showRawMarkdown"),
      onSelect: onToggleRaw,
    });
  }
  if (onRegenerate) items.push({ key: "regenerate", icon: <RefreshCw {...ACTION_ICON} />, label: t("chat.regenerate"), onSelect: onRegenerate });
  items.push(...pinItem(pin), ...taskItem(task), ...linkItem(link), idItem(messageId));
  return items;
}

export function userMessageMenu({ messageId, onEdit, onWithdraw, pin, task, link }: { messageId: string; onEdit?: () => void; onWithdraw?: () => void; pin?: PinAction; task?: TaskAction; link?: LinkAction }): MessageMenuItem[] {
  return [
    ...(onEdit ? [{ key: "edit", icon: <Pencil {...ACTION_ICON} />, label: t("chat.editMessage"), onSelect: onEdit, idleOnly: true }] : []),
    ...(onWithdraw ? [{ key: "withdraw", icon: <Trash2 {...ACTION_ICON} />, label: t("chat.withdrawMessage"), onSelect: onWithdraw, idleOnly: true }] : []),
    ...pinItem(pin),
    ...taskItem(task),
    ...linkItem(link),
    idItem(messageId),
  ];
}
