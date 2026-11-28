// The pinned bar, the header's pins shortcut and the pins panel: Discord's model, in Whilo's design language. The
// bar sits under the channel header and shows the latest pin (who wrote it, its first line) plus how many there
// are; the header button opens the same list even while nothing is pinned. A click on a row jumps to its message
// and, for whoever may curate, can unpin.
//
// Pure decisions live in lib/channel-pins; this file only draws them and dispatches the toggle.
import { useMemo, useRef, useState, type CSSProperties } from "react";
import { Pin, PinOff, X } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { hasPins, pinAuthor, pinPreview, pinsOf, togglePin, type PinTarget } from "@/lib/channel-pins";
import { usePopoverDismiss } from "@/hooks/use-popover-dismiss";
import { useStore, type Group } from "@/state/store";
import { BotAvatar } from "./Avatar";
import { useMenuMotion } from "./MenuMotion";
import { MENU_SHEET } from "./menu-recipe";

/** Persist a new pin list: the latest pin rides `pinnedMessageId` for the bar and older clients. */
export function usePinDispatch(group: Group) {
  const { dispatch } = useStore();
  const remoteClient = window.ogb?.remoteClient?.active === true;
  return useMemo(
    () => (messageId: string) => {
      if (remoteClient) return;
      const next = togglePin(group.pinnedMessageIds?.length ? group.pinnedMessageIds : (group.pinnedMessageId ? [group.pinnedMessageId] : []), messageId);
      dispatch({
        type: "patchGroup",
        groupId: group.id,
        patch: { pinnedMessageIds: next, pinnedMessageId: next[0] ?? "" },
      });
    },
    [dispatch, group.id, group.pinnedMessageId, group.pinnedMessageIds, remoteClient],
  );
}

/** Which pins this channel holds, resolving ids against the messages on screen. */
export function useChannelPins(group: Group): PinTarget[] {
  return useMemo(() => {
    const ids = group.pinnedMessageIds?.length ? group.pinnedMessageIds : (group.pinnedMessageId ? [group.pinnedMessageId] : []);
    return pinsOf(ids, group.messages);
  }, [group.messages, group.pinnedMessageId, group.pinnedMessageIds]);
}

/** The pins list's open state, its rows and the jump/unpin actions both the bar and the header button share. */
function usePinsPopover(group: Group) {
  const pins = useChannelPins(group);
  const { dispatch } = useStore();
  const toggle = usePinDispatch(group);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const motion = useMenuMotion(open);
  usePopoverDismiss(open, root, () => setOpen(false));
  const jump = (messageId: string) => {
    setOpen(false);
    dispatch({ type: "focusMessage", threadId: group.threadId, messageId });
  };
  return { pins, open, setOpen, root, motion, jump, toggle };
}

function PinsPanelBody({ group, pins, onJump, onUnpin }: {
  group: Group;
  pins: PinTarget[];
  onJump: (messageId: string) => void;
  onUnpin: (messageId: string) => void;
}) {
  return (
    <>
      <div className="flex items-center justify-between px-2 pb-1 pt-1.5">
        <span className="text-[12px] font-medium text-ink-secondary">{t("channel.pins.title", { name: group.name })}</span>
        <span className="rounded-full bg-raised px-1.5 text-[11px] leading-4 text-ink-tertiary">{pins.length}</span>
      </div>
      <div className="min-h-0 overflow-y-auto">
        {pins.length === 0 && (
          <p className="px-2 py-3 text-[13px] text-ink-secondary">{t("channel.pins.empty")}</p>
        )}
        {pins.map((pin) => {
          const rowAuthor = pinAuthor(pin, t("chat.you"), t("room.aBot"));
          const rowText = pinPreview(pin);
          return (
            <div key={pin.id} className="group flex items-center gap-1 px-1">
              <button
                type="button"
                data-pin-jump={pin.id}
                onClick={() => onJump(pin.id)}
                className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-menu-hover"
              >
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-raised text-ink-secondary">
                  {pin.from ? <BotAvatar bot={{ id: pin.from.name, name: pin.from.name } as never} size={18} /> : <span className="text-[10px]">{rowAuthor.slice(0, 1)}</span>}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-medium text-ink">{rowAuthor}</span>
                  <span dir="auto" className="block truncate text-[13px] text-ink-secondary">{rowText || t("channel.pins.noText")}</span>
                </span>
              </button>
              <button
                type="button"
                data-pin-unpin={pin.id}
                onClick={() => onUnpin(pin.id)}
                aria-label={t("channel.pins.unpin", { name: rowAuthor })}
                title={t("chat.unpin")}
                className="shrink-0 rounded p-1.5 text-ink-tertiary opacity-0 transition-opacity hover:bg-raised hover:text-ink focus-visible:opacity-100 group-hover:opacity-100"
              >
                <PinOff size={13} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}

/**
 * The bar under a channel's header, only while something is pinned: the latest pin and how many there are. A click
 * opens every pin. Nothing pinned, nothing shown — no empty chrome above the conversation.
 */
export function ChannelPinnedBar({ group }: { group: Group }) {
  const { pins, open, setOpen, root, motion, jump, toggle } = usePinsPopover(group);

  if (!hasPins(pins)) return null;
  const latest = pins[0];
  const author = pinAuthor(latest, t("chat.you"), t("room.aBot"));
  const preview = pinPreview(latest);

  return (
    <div ref={root} className="relative w-full px-5" data-channel-pinned-bar>
      <div className="mb-2 flex items-center gap-2 rounded-lg border border-accent/25 bg-accent/[0.07] px-3 py-1.5">
        <Pin size={12} className="shrink-0 text-accent" aria-hidden="true" />
        <button
          type="button"
          data-channel-pins-toggle
          onClick={() => setOpen((value) => !value)}
          aria-haspopup="dialog"
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-baseline gap-2 text-left"
          title={t("chat.pinnedJump")}
        >
          <span className="shrink-0 text-[12px] font-medium text-accent">{author}</span>
          <span dir="auto" className="truncate text-[13px] text-ink-secondary">{preview}</span>
        </button>
        {pins.length > 1 && (
          <span className="shrink-0 rounded-full bg-accent/15 px-1.5 text-[11px] leading-4 text-accent">{pins.length}</span>
        )}
        <button
          type="button"
          onClick={() => toggle(latest.id)}
          aria-label={t("chat.unpinMessage")}
          title={t("chat.unpin")}
          className="shrink-0 rounded p-0.5 text-ink-secondary hover:bg-raised hover:text-ink"
        >
          <X size={13} aria-hidden="true" />
        </button>
      </div>

      {motion.shown && (
        <div
          role="dialog"
          aria-label={t("channel.pins.title", { name: group.name })}
          data-channel-pins-panel
          className={cn(
            "absolute left-5 right-5 top-full z-40 mt-1 flex max-h-[min(420px,60vh)] flex-col overflow-hidden",
            MENU_SHEET,
            motion.className,
          )}
          {...motion.exitProps}
        >
          <PinsPanelBody group={group} pins={pins} onJump={jump} onUnpin={toggle} />
        </div>
      )}
    </div>
  );
}

/**
 * The channel header's pin shortcut (the reference's `ChannelPinsButton`): always visible, opens every pin — or
 * that there are none yet — under the header's icon row.
 */
export function ChannelPinsButton({ group, style }: { group: Group; style?: CSSProperties }) {
  const { pins, open, setOpen, root, motion, jump, toggle } = usePinsPopover(group);
  const label = t("room.header.pins");
  return (
    <div ref={root} className="relative">
      <button
        type="button"
        style={style}
        data-channel-pins-button
        onClick={() => setOpen((value) => !value)}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={label}
        className={cn(
          "flex size-8 items-center justify-center rounded-full transition-colors hover:bg-ink/[0.06]",
          open ? "text-accent" : "text-ink-secondary hover:text-ink",
        )}
      >
        <Pin size={16} aria-hidden="true" />
      </button>
      {motion.shown && (
        <div
          role="dialog"
          aria-label={t("channel.pins.title", { name: group.name })}
          data-channel-pins-panel
          className={cn(
            "absolute right-0 top-full z-40 mt-1 flex max-h-[min(420px,60vh)] w-80 max-w-[calc(100vw-2rem)] flex-col overflow-hidden",
            MENU_SHEET,
            motion.className,
          )}
          {...motion.exitProps}
        >
          <PinsPanelBody group={group} pins={pins} onJump={jump} onUnpin={toggle} />
        </div>
      )}
    </div>
  );
}
