import { BarChart3, CalendarClock, Flag, FolderOpen, HardDrive, Inbox, LayoutGrid, MessageSquare, Puzzle, Search, Sheet, UsersRound, X, Zap } from "lucide-react";

import { useCloudFilesReady } from "@/lib/cloud-files";
import { t } from "@/lib/i18n";
import { openInbox, useInboxSupport } from "@/state/inbox";
import { useStore } from "@/state/store";

import { CloudRoomCard } from "./CloudRoomCard";
import { CloudUsageCard } from "./CloudUsageMeter";
import { useAutomationsNeedYou } from "./SidebarFooterNav";
import { SidebarPopoverMenu, type SidebarMenuItem } from "./SidebarPopoverMenu";
import { UpdateIndicator } from "./UpdateIndicator";

/** The phone's bottom bar: a round button for the tools that are rows in the desktop sidebar, and a search pill. */
export function SidebarPhoneBar({ query, onQuery }: { query: string; onQuery: (query: string) => void }) {
  const { state, dispatch } = useStore();
  const automationsNeedYou = useAutomationsNeedYou();
  const filesReady = useCloudFilesReady();
  const inboxSupport = useInboxSupport();
  const items: SidebarMenuItem[] = [
    {
      key: "automations",
      label: t("sidebar.nav.automations"),
      icon: <Zap size={18} />,
      active: state.activeView === "routines",
      attention: automationsNeedYou,
      onSelect: () => dispatch({ type: "showRoutines", view: "list" }),
    },
    {
      key: "team-map",
      label: t("sidebar.nav.teamMap"),
      icon: <UsersRound size={18} />,
      active: state.activeView === "team-map",
      onSelect: () => dispatch({ type: "showTeamMap" }),
    },
    {
      key: "whiteboard",
      label: t("sidebar.nav.whiteboard"),
      icon: <LayoutGrid size={18} />,
      active: state.activeView === "whiteboard",
      onSelect: () => dispatch({ type: "showSurface", surface: "whiteboard" }),
    },
    {
      key: "sheets",
      label: t("sidebar.nav.sheets"),
      icon: <Sheet size={18} />,
      active: state.activeView === "sheets",
      onSelect: () => dispatch({ type: "showSurface", surface: "sheets" }),
    },
    {
      key: "whilo-data",
      label: t("sidebar.nav.data"),
      icon: <BarChart3 size={18} />,
      active: state.activeView === "whilo-data",
      onSelect: () => dispatch({ type: "showSurface", surface: "whilo-data" }),
    },
    {
      key: "missions",
      label: t("sidebar.nav.missions"),
      icon: <Flag size={18} />,
      active: state.activeView === "missions",
      onSelect: () => dispatch({ type: "showSurface", surface: "missions" }),
    },
    {
      key: "drive",
      label: t("sidebar.nav.drive"),
      icon: <HardDrive size={18} />,
      active: state.activeView === "drive",
      onSelect: () => dispatch({ type: "showSurface", surface: "drive" }),
    },
    {
      key: "scheduled",
      label: t("sidebar.nav.scheduled"),
      icon: <CalendarClock size={18} />,
      active: state.activeView === "scheduled",
      onSelect: () => dispatch({ type: "showSurface", surface: "scheduled" }),
    },
    {
      key: "messages",
      label: t("messages.title"),
      icon: <MessageSquare size={18} />,
      active: state.activeView === "messages",
      onSelect: () => dispatch({ type: "showSurface", surface: "messages" }),
    },
    ...(inboxSupport !== "no" ? [{
      key: "inbox",
      label: t("inbox.panel.title"),
      icon: <Inbox size={18} />,
      onSelect: () => openInbox(),
    }] : []),
    ...(filesReady ? [{
      key: "files",
      label: t("sidebar.nav.files"),
      icon: <FolderOpen size={18} />,
      active: state.activeView === "files",
      onSelect: () => dispatch({ type: "showFiles" }),
    }] : []),
    {
      key: "apps",
      label: t("sidebar.nav.apps"),
      icon: <Puzzle size={18} />,
      active: state.pluginsOpen,
      onSelect: () => dispatch({ type: "togglePlugins", open: true }),
    },
  ];
  return (
    <div data-sidebar-phone-bar className="px-3 pb-3 pt-1">
      <CloudRoomCard />
      <CloudUsageCard />
      <div className="flex items-center gap-2 not-first:mt-2">
        <SidebarPopoverMenu
          items={items}
          ariaLabel={t("sidebar.tools")}
          triggerClassName="shrink-0 rounded-full"
          triggerTitle={t("sidebar.tools")}
          renderTrigger={({ open }) => (
            <span className={`relative flex size-11 items-center justify-center rounded-full border border-hairline text-ink ${open ? "bg-raised" : "bg-card"}`}>
              <LayoutGrid size={19} aria-hidden="true" />
              {automationsNeedYou && <span aria-hidden className="absolute right-1 top-1 size-2.5 rounded-full bg-danger ring-2 ring-app" />}
            </span>
          )}
        />
        <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full border border-hairline bg-card pl-3.5 pr-1.5 text-ink-secondary focus-within:border-focus">
          <Search size={17} aria-hidden="true" className="shrink-0" />
          <input
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            onKeyDown={(event) => event.key === "Escape" && onQuery("")}
            placeholder={t("sidebar.search")}
            aria-label={t("sidebar.searchAria")}
            enterKeyHint="search"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-ink placeholder:text-ink-secondary focus:outline-none"
          />
          {query !== "" && (
            <button
              type="button"
              onClick={() => onQuery("")}
              aria-label={t("sidebar.searchClose")}
              className="flex size-7 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-raised hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
          <UpdateIndicator />
        </div>
      </div>
    </div>
  );
}
