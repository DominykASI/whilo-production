// The Messages row under Inbox: the phone-first quick composer as a place you can return to.
import { MessageSquare } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { useStore } from "@/state/store";

export function SidebarMessagesRow({ icons, large, onOpened }: {
  icons: boolean;
  /** Simple's row, sized as its bots' rows are. */
  large: boolean;
  onOpened?: () => void;
}) {
  const { state, dispatch } = useStore();
  const open = state.activeView === "messages";
  const label = t("messages.title");
  const openMessages = () => {
    dispatch({ type: "showSurface", surface: "messages" });
    onOpened?.();
  };
  if (icons) {
    return (
      <button type="button" data-sidebar-messages="" aria-label={label} title={label} aria-current={open ? "page" : undefined} onClick={openMessages}
        className={cn("relative mx-auto mb-1 flex size-[46px] shrink-0 items-center justify-center rounded-xl text-ink-secondary hover:bg-raised hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus", open && "bg-raised text-ink")}>
        <MessageSquare size={20} strokeWidth={1.5} aria-hidden="true" />
      </button>
    );
  }
  return (
    <div className="px-2 pb-1">
      <button type="button" data-sidebar-messages="" aria-label={label} title={label} aria-current={open ? "page" : undefined} onClick={openMessages}
        className={cn("flex w-full min-w-0 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left outline-none hover:bg-raised/60 focus-visible:ring-2 focus-visible:ring-accent/60", open && "bg-raised")}>
        <span className={cn("grid shrink-0 place-items-center rounded-full bg-raised text-ink-secondary", large ? "size-9" : "size-8")}>
          <MessageSquare size={large ? 18 : 16} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <span className={cn("min-w-0 flex-1 truncate text-ink", large ? "text-[14px] font-medium leading-5" : "text-[15px] font-semibold leading-5")}>{label}</span>
      </button>
    </div>
  );
}
