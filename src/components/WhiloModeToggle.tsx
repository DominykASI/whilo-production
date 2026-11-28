import { useRef, useState } from "react";
import { Check, ChevronDown, Hash, LayoutGrid, MessageSquare, MessagesSquare, PawPrint } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { useStore } from "@/state/store";
import { openInbox } from "@/state/inbox";
import { syncWhiloModeUrl, useWhiloMode, writeWhiloMode, type WhiloExperienceMode } from "@/lib/whilo-mode";
import { usePopoverDismiss } from "@/hooks/use-popover-dismiss";
import { useMenuMotion } from "./MenuMotion";
import { MENU_HEADING, MENU_ITEM, MENU_ITEM_SEPARATOR, MENU_SHEET } from "./menu-recipe";

export type WhiloMode = WhiloExperienceMode;

const writeMode = writeWhiloMode;

/** The product's front door, in one dropdown: the two modes (Pets the companion, Dots the complete workspace) and the
 * two rooms work happens in. Channels is the Discord-style surface people and pets share; Messages is the phone-first
 * composer. Keeping them here, next to the mode switch, is why a person never has to hunt the sidebar for them. */
export function WhiloModeToggle({
  className,
  variant = "default",
  barClassName,
  onBeforeDots,
}: {
  className?: string;
  variant?: "default" | "bar";
  barClassName?: string;
  /** Optional hook before switching to Dots (kept for compatibility; no longer used for external open). */
  onBeforeDots?: () => void;
}) {
  // The shared hook is the single source of truth, so the label always matches what the sidebar is actually showing.
  const mode = useWhiloMode();
  const { state, dispatch } = useStore();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const motion = useMenuMotion(open);

  usePopoverDismiss(open, rootRef, () => setOpen(false));

  // writeWhiloMode owns the mode→interface coupling: Dots reveals the complete tool set instead of an empty footer.
  const selectMode = (next: WhiloMode) => {
    if (next === "dots") onBeforeDots?.();
    writeMode(next);
    syncWhiloModeUrl(next);
    setOpen(false);
  };

  // Channels opens the first channel there is, so the door is never a dead click; with none, the person is taken to the
  // chat where a channel is made. Messages is the quick composer.
  const openChannels = () => {
    const channel = state.groups.find((group) => !group.dm) ?? state.groups[0];
    if (channel) dispatch({ type: "select", id: channel.id });
    else dispatch({ type: "showChat" });
    setOpen(false);
  };

  const openMessages = () => {
    dispatch({ type: "showSurface", surface: "messages" });
    setOpen(false);
  };

  // Threads is the cross-channel list: every conversation, wherever it lives.
  const openThreads = () => {
    dispatch({ type: "showSurface", surface: "threads" });
    setOpen(false);
  };

  const openInboxSurface = () => {
    openInbox();
    setOpen(false);
  };

  const inDots = mode === "dots";
  const TriggerIcon = inDots ? LayoutGrid : PawPrint;
  const label = inDots ? "Dots" : "Pets";
  const menuId = "whilo-mode-menu";
  const channelCount = state.groups.filter((group) => !group.dm).length;

  return (
    <div ref={rootRef} data-whilo-mode-dropdown className={cn("relative", className)}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={motion.shown ? menuId : undefined}
        aria-label={`Whilo: ${label}`}
        title={`Whilo: ${label}`}
        data-whilo-mode-trigger
        onClick={() => setOpen((value) => !value)}
        className={cn(
          variant === "bar"
            ? cn(
                "flex h-[22px] items-center gap-1 rounded-md px-1.5 text-ink-secondary transition-colors hover:bg-ink/[0.07] hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus",
                open && "bg-ink/[0.07] text-ink",
                barClassName,
              )
            : cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised/60 px-2.5 text-[12px] font-medium text-ink-secondary transition-colors hover:bg-raised hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
                open && "bg-raised text-ink",
              ),
        )}
      >
        <TriggerIcon size={variant === "bar" ? 14 : 15} strokeWidth={1.75} aria-hidden="true" />
        {variant !== "bar" && <span>{label}</span>}
        <ChevronDown
          size={12}
          strokeWidth={2}
          aria-hidden="true"
          className={cn("opacity-70 transition-transform", open && "rotate-180")}
        />
      </button>

      {motion.shown && (
        <div
          id={menuId}
          role="menu"
          aria-label="Whilo"
          data-whilo-mode-menu
          className={cn(
            "absolute left-0 top-full z-50 mt-1 min-w-[248px] overflow-hidden",
            MENU_SHEET,
            motion.className,
          )}
          {...motion.exitProps}
        >
          <div className={MENU_HEADING}>{t("modules.label")}</div>

          <button type="button" role="menuitem" data-module="channels" onClick={openChannels} className={cn(MENU_ITEM, "text-ink hover:bg-menu-hover")}>
            <Hash size={16} className="shrink-0 text-ink-secondary" aria-hidden="true" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span>{t("modules.channels")}</span>
              <span className="text-[12px] font-normal leading-4 text-ink-secondary">{t("modules.channels.hint")}</span>
            </span>
            {channelCount > 0 && (
              <span className="shrink-0 rounded-full bg-raised px-1.5 text-[11px] leading-4 text-ink-tertiary">{channelCount}</span>
            )}
          </button>

          <button type="button" role="menuitem" data-module="messages" onClick={openMessages} className={cn(MENU_ITEM, "text-ink hover:bg-menu-hover")}>
            <MessageSquare size={16} className="shrink-0 text-ink-secondary" aria-hidden="true" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span>{t("modules.messages")}</span>
              <span className="text-[12px] font-normal leading-4 text-ink-secondary">{t("modules.messages.hint")}</span>
            </span>
          </button>

          <button type="button" role="menuitem" data-module="threads" onClick={openThreads} className={cn(MENU_ITEM, "text-ink hover:bg-menu-hover")}>
            <MessagesSquare size={16} className="shrink-0 text-ink-secondary" aria-hidden="true" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span>{t("modules.threads")}</span>
              <span className="text-[12px] font-normal leading-4 text-ink-secondary">{t("modules.threads.hint")}</span>
            </span>
          </button>

          <button type="button" role="menuitem" data-module="inbox" onClick={openInboxSurface} className={cn(MENU_ITEM, "text-ink hover:bg-menu-hover")}>
            <PawPrint size={16} className="shrink-0 text-ink-secondary" aria-hidden="true" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span>{t("modules.inbox")}</span>
              <span className="text-[12px] font-normal leading-4 text-ink-secondary">{t("modules.inbox.hint")}</span>
            </span>
          </button>

          <div className={MENU_ITEM_SEPARATOR} />

          <button
            type="button"
            role="menuitemradio"
            aria-checked={mode === "pets"}
            data-mode="pets"
            onClick={() => selectMode("pets")}
            className={cn(MENU_ITEM, mode === "pets" ? "bg-menu-active text-ink" : "text-ink hover:bg-menu-hover")}
          >
            <PawPrint size={16} className="shrink-0 text-ink-secondary" aria-hidden="true" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span>Pets</span>
              <span className="text-[12px] font-normal leading-4 text-ink-secondary">{t("modules.pets.hint")}</span>
            </span>
            {mode === "pets" && <Check size={14} className="shrink-0 text-accent" aria-hidden="true" />}
          </button>

          <button
            type="button"
            role="menuitemradio"
            aria-checked={mode === "dots"}
            data-mode="dots"
            onClick={() => selectMode("dots")}
            className={cn(MENU_ITEM, mode === "dots" ? "bg-menu-active text-ink" : "text-ink hover:bg-menu-hover")}
          >
            <LayoutGrid size={16} className="shrink-0 text-ink-secondary" aria-hidden="true" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span>Dots</span>
              <span className="text-[12px] font-normal leading-4 text-ink-secondary">{t("modules.dots.hint")}</span>
            </span>
            {mode === "dots" && <Check size={14} className="shrink-0 text-accent" aria-hidden="true" />}
          </button>
        </div>
      )}
    </div>
  );
}
