import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { BarChart3, Bot as BotIcon, CalendarClock, Ellipsis, Flag, FolderOpen, Gauge, HardDrive, Inbox, Library, ListTodo, MessageSquare, Package, Puzzle, Server, Sheet, Sparkles, Store, UsersRound, Workflow, X, Zap } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { botShowsUnread } from "@/lib/bot-unread";
import { useCloudFilesReady } from "@/lib/cloud-files";
import { useStore } from "@/state/store";
import { openInbox, useInboxPanel, useInboxSupport, useInboxView } from "@/state/inbox";
import { waitingCount } from "./inbox/inbox-view";
import {
  MOBILE_NAV_CATALOG,
  MOBILE_NAV_MAX_ITEMS,
  mobileNavLabelKey,
  moveMobileNav,
  setMobileNav,
  swapMobileNav,
  useMobileNav,
  type MobileNavItemId,
} from "@/lib/mobile-nav-preferences";
import { useAutomationsNeedYou } from "./SidebarFooterNav";
import { useWhiloMode, toolAllowedInMode } from "@/lib/whilo-mode";

const ICONS: Record<MobileNavItemId, typeof Store> = {
  chat: BotIcon,
  messages: MessageSquare,
  inbox: Inbox,
  workflows: Workflow,
  tasks: ListTodo,
  usage: Gauge,
  library: Library,
  "server-cloud": Server,
  plans: Sparkles,
  automations: Zap,
  "team-map": UsersRound,
  sheets: Sheet,
  "whilo-data": BarChart3,
  files: FolderOpen,
  apps: Puzzle,
  marketplace: Package,
  missions: Flag,
  drive: HardDrive,
  scheduled: CalendarClock,
  store: Store,
};

interface NavAction {
  key: MobileNavItemId;
  label: string;
  icon: ReactNode;
  active: boolean;
  attention?: boolean;
  run: () => void;
}

function useNavActions(): Record<MobileNavItemId, NavAction> {
  const { state, dispatch } = useStore();
  const automationsNeedYou = useAutomationsNeedYou();
  const inboxPanel = useInboxPanel();
  const inboxView = useInboxView();
  const face = (id: MobileNavItemId): ReactNode => {
    const Icon = ICONS[id];
    return <Icon size={19} aria-hidden="true" />;
  };
  const petsUnread = state.bots.some((bot) => !bot.hidden && botShowsUnread(bot));
  const roomsUnread = state.groups.some((group) => group.unread);
  return {
    chat: { key: "chat", label: t(mobileNavLabelKey("chat")), icon: face("chat"), active: state.activeView === "chat", attention: petsUnread, run: () => dispatch({ type: "showChat" }) },
    messages: { key: "messages", label: t(mobileNavLabelKey("messages")), icon: face("messages"), active: state.activeView === "messages", attention: roomsUnread, run: () => dispatch({ type: "showSurface", surface: "messages" }) },
    inbox: { key: "inbox", label: t(mobileNavLabelKey("inbox")), icon: face("inbox"), active: inboxPanel.open, attention: waitingCount(inboxView) > 0, run: () => openInbox() },
    workflows: { key: "workflows", label: t("sidebar.nav.workflows"), icon: face("workflows"), active: state.activeView === "workflows", run: () => dispatch({ type: "showSurface", surface: "workflows" }) },
    tasks: { key: "tasks", label: t("sidebar.nav.tasks"), icon: face("tasks"), active: state.activeView === "tasks", run: () => dispatch({ type: "showSurface", surface: "tasks" }) },
    usage: { key: "usage", label: t("sidebar.nav.usage"), icon: face("usage"), active: state.activeView === "usage", run: () => dispatch({ type: "showSurface", surface: "usage" }) },
    library: { key: "library", label: t("sidebar.nav.library"), icon: face("library"), active: state.activeView === "library", run: () => dispatch({ type: "showSurface", surface: "library" }) },
    "server-cloud": { key: "server-cloud", label: t("sidebar.nav.serverCloud"), icon: face("server-cloud"), active: state.activeView === "server-cloud", run: () => dispatch({ type: "showSurface", surface: "server-cloud" }) },
    plans: { key: "plans", label: t("sidebar.nav.plans"), icon: face("plans"), active: state.activeView === "plans", run: () => dispatch({ type: "showSurface", surface: "plans" }) },
    automations: { key: "automations", label: t("sidebar.nav.automations"), icon: face("automations"), active: state.activeView === "routines", attention: automationsNeedYou, run: () => dispatch({ type: "showRoutines", view: "list" }) },
    "team-map": { key: "team-map", label: t("sidebar.nav.teamMap"), icon: face("team-map"), active: state.activeView === "team-map", run: () => dispatch({ type: "showTeamMap" }) },
    sheets: { key: "sheets", label: t("sidebar.nav.sheets"), icon: face("sheets"), active: state.activeView === "sheets", run: () => dispatch({ type: "showSurface", surface: "sheets" }) },
    "whilo-data": { key: "whilo-data", label: t("sidebar.nav.data"), icon: face("whilo-data"), active: state.activeView === "whilo-data", run: () => dispatch({ type: "showSurface", surface: "whilo-data" }) },
    files: { key: "files", label: t("sidebar.nav.files"), icon: face("files"), active: state.activeView === "files", run: () => dispatch({ type: "showFiles" }) },
    apps: { key: "apps", label: t("sidebar.nav.apps"), icon: face("apps"), active: state.pluginsOpen, run: () => dispatch({ type: "togglePlugins", open: true }) },
    marketplace: { key: "marketplace", label: t("sidebar.nav.marketplace"), icon: face("marketplace"), active: state.activeView === "marketplace", run: () => dispatch({ type: "showSurface", surface: "marketplace" }) },
    missions: { key: "missions", label: t("sidebar.nav.missions"), icon: face("missions"), active: state.activeView === "missions", run: () => dispatch({ type: "showSurface", surface: "missions" }) },
    drive: { key: "drive", label: t("sidebar.nav.drive"), icon: face("drive"), active: state.activeView === "drive", run: () => dispatch({ type: "showSurface", surface: "drive" }) },
    scheduled: { key: "scheduled", label: t("sidebar.nav.scheduled"), icon: face("scheduled"), active: state.activeView === "scheduled", run: () => dispatch({ type: "showSurface", surface: "scheduled" }) },
    store: { key: "store", label: t("sidebar.nav.store"), icon: face("store"), active: state.pluginsOpen, run: () => dispatch({ type: "togglePlugins", open: true }) },
  };
}

function availableCatalog(filesReady: boolean): MobileNavItemId[] {
  return MOBILE_NAV_CATALOG.filter((id) => id !== "files" || filesReady);
}

export function MobileNavBar() {
  const rawItems = useMobileNav();
  const mode = useWhiloMode();
  const actions = useNavActions();
  const filesReady = useCloudFilesReady();
  const inboxSupport = useInboxSupport();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dragId, setDragId] = useState<MobileNavItemId | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const closeSheet = useCallback(() => {
    setSheetOpen(false);
    editButtonRef.current?.focus();
  }, []);

  const visibleForMode = useCallback((id: MobileNavItemId) => {
    if (id === "chat" || id === "store" || id === "apps" || id === "messages") return true;
    if (id === "inbox") return inboxSupport !== "no";
    if (id === "automations") return toolAllowedInMode("automations", mode);
    if (id === "files") return toolAllowedInMode("files", mode) && filesReady;
    if (id === "workflows" || id === "tasks" || id === "usage" || id === "library" || id === "server-cloud" || id === "plans" || id === "marketplace" || id === "sheets" || id === "whilo-data" || id === "team-map" || id === "missions" || id === "drive" || id === "scheduled") {
      return toolAllowedInMode(id, mode);
    }
    return mode === "dots";
  }, [filesReady, inboxSupport, mode]);
  const catalog = availableCatalog(filesReady).filter(visibleForMode);
  const slotsBase = rawItems.filter(visibleForMode);
  // Mode filtering can hide saved slots (Pets hides the Dots-only tools): fill the empty ones from the catalog so the
  // bar never collapses to a couple of items. Filled ids persist only if the person edits the bar afterwards.
  const slots = [...slotsBase];
  for (const id of catalog) {
    if (slots.length >= MOBILE_NAV_MAX_ITEMS) break;
    if (!slots.includes(id)) slots.push(id);
  }

  const apply = useCallback((next: readonly MobileNavItemId[]) => {
    const hidden = rawItems.filter((id) => !visibleForMode(id) && !next.includes(id));
    setMobileNav([...next, ...hidden]);
  }, [rawItems, visibleForMode]);

  const onSlotDragOver = (event: React.DragEvent, index: number) => {
    event.preventDefault();
    if (!dragId) return;
    const next = moveMobileNav(slots, dragId, index);
    if (next.join() !== slots.join()) apply(next);
  };

  const go = useCallback((id: MobileNavItemId) => {
    actions[id].run();
    closeSheet();
  }, [actions, closeSheet]);

  return (
    <nav
      ref={barRef}
      data-mobile-nav
      aria-label={t("mobileNav.aria")}
      className="relative flex shrink-0 items-stretch gap-1 border-t border-hairline bg-app/95 px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2 backdrop-blur-xl md:hidden"
    >
      <div className="flex min-w-0 flex-1 items-stretch justify-around gap-1">
        {slots.map((id, index) => {
          const action = actions[id];
          return (
            <button
              key={id}
              type="button"
              data-mobile-nav-item={id}
              aria-current={action.active ? "page" : undefined}
              aria-label={action.label}
              title={action.label}
              draggable
              onDragStart={() => setDragId(id)}
              onDragEnd={() => setDragId(null)}
              onDragOver={(event) => onSlotDragOver(event, index)}
              onDragLeave={() => undefined}
              onClick={() => action.run()}
              className={cn(
                "relative flex min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl px-1 py-1.5 transition-colors",
                action.active ? "bg-raised text-ink" : "text-ink-secondary hover:bg-raised/60 hover:text-ink",
                dragId === id && "opacity-50",
              )}
            >
              <span className="relative flex size-6 items-center justify-center">
                {action.icon}
                {action.attention && <span aria-hidden className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-danger ring-2 ring-app" />}
              </span>
              <span className="w-full truncate text-center text-[11px] font-medium leading-4">{action.label}</span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        ref={editButtonRef}
        data-mobile-nav-edit
        aria-expanded={sheetOpen}
        aria-controls="mobile-nav-sheet"
        aria-label={t("mobileNav.menu")}
        title={t("mobileNav.menu")}
        onClick={() => (sheetOpen ? closeSheet() : setSheetOpen(true))}
        className={cn(
          "flex w-11 shrink-0 cursor-pointer items-center justify-center rounded-2xl transition-colors",
          sheetOpen ? "bg-accent/15 text-accent" : "text-ink-secondary hover:bg-raised/60 hover:text-ink",
        )}
      >
        <Ellipsis size={20} aria-hidden="true" />
      </button>
      {sheetOpen && (
        <NavSheet
          catalog={catalog}
          actions={actions}
          slots={slots}
          onNavigate={go}
          onApply={apply}
          onClose={closeSheet}
        />
      )}
    </nav>
  );
}

function NavSheet({
  catalog,
  actions,
  slots,
  onNavigate,
  onApply,
  onClose,
}: {
  catalog: readonly MobileNavItemId[];
  actions: Record<MobileNavItemId, NavAction>;
  slots: readonly MobileNavItemId[];
  onNavigate: (id: MobileNavItemId) => void;
  onApply: (next: readonly MobileNavItemId[]) => void;
  onClose: () => void;
}) {
  const [target, setTarget] = useState(0);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const slotCount = Math.max(slots.length, 1);
  const place = (id: MobileNavItemId) => {
    const bounded = Math.min(target, slotCount - 1);
    const usedAt = slots.indexOf(id);
    onApply(usedAt === -1 ? swapMobileNav(slots, id, bounded) : moveMobileNav(slots, id, bounded));
  };
  return createPortal(
    <div className="fixed inset-0 z-50 md:hidden">
      <div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-black/50" />
      <div
        id="mobile-nav-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={t("mobileNav.menu")}
        className="absolute inset-x-0 bottom-0 flex max-h-[80dvh] flex-col overflow-hidden rounded-t-2xl border-t border-hairline bg-panel pb-[max(env(safe-area-inset-bottom),0.75rem)] shadow-2xl shadow-black/50"
      >
        <div aria-hidden="true" className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-ink/15" />
        <div className="flex items-center justify-between px-4 pb-1 pt-2">
          <p className="text-[13px] font-medium text-ink">{t("mobileNav.menu")}</p>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("sidebar.searchClose")}
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-raised hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-2">
          <p className="px-1 pb-2 pt-1 text-[12px] font-medium text-ink-secondary">{t("mobileNav.allSections")}</p>
          <div className="grid grid-cols-4 gap-1.5">
            {catalog.map((id) => {
              const action = actions[id];
              const onBar = slots.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  data-mobile-nav-sheet-item={id}
                  data-on-bar={onBar ? "" : undefined}
                  onClick={() => onNavigate(id)}
                  aria-current={action.active ? "page" : undefined}
                  className={cn(
                    "relative flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-center transition-colors",
                    action.active ? "bg-raised text-ink" : "text-ink-secondary hover:bg-raised/60 hover:text-ink",
                  )}
                >
                  <span className="relative flex size-6 items-center justify-center">
                    {action.icon}
                    {action.attention && <span aria-hidden className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-danger ring-2 ring-panel" />}
                    {onBar && <span aria-hidden className="absolute -bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full bg-accent" />}
                  </span>
                  <span className="w-full truncate text-[11px] font-medium leading-4">{action.label}</span>
                </button>
              );
            })}
          </div>
          <div className="mx-1 my-3 h-px bg-hairline/60" />
          <p className="px-1 pb-2 text-[12px] font-medium text-ink-secondary">{t("mobileNav.editBar")}</p>
          <div role="radiogroup" aria-label={t("mobileNav.slotAria")} className="mb-2 flex items-center gap-1.5 px-0.5">
            {Array.from({ length: slotCount }, (_, index) => {
              const id = slots[index];
              const action = id ? actions[id] : null;
              return (
                <button
                  key={index}
                  type="button"
                  role="radio"
                  aria-checked={target === index}
                  aria-label={action ? action.label : t("mobileNav.slotEmpty", { number: index + 1 })}
                  onClick={() => setTarget(index)}
                  className={cn(
                    "flex size-11 items-center justify-center rounded-xl border text-ink transition-colors",
                    target === index ? "border-accent bg-accent/10" : "border-hairline hover:bg-raised",
                  )}
                >
                  {action ? action.icon : <span className="text-[11px] text-ink-tertiary">{index + 1}</span>}
                </button>
              );
            })}
          </div>
          <p className="px-1 pb-2 text-[12px] leading-4 text-ink-tertiary">{t("mobileNav.placeHint", { count: MOBILE_NAV_MAX_ITEMS })}</p>
          <div className="grid grid-cols-4 gap-1.5">
            {catalog.map((id) => {
              const action = actions[id];
              const usedAt = slots.indexOf(id);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => place(id)}
                  aria-pressed={usedAt !== -1}
                  className={cn(
                    "flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-center transition-colors",
                    usedAt !== -1 ? "bg-raised text-ink" : "text-ink-secondary hover:bg-raised/60 hover:text-ink",
                  )}
                >
                  <span className="flex size-6 items-center justify-center">{action.icon}</span>
                  <span className="w-full truncate text-[10px] leading-3">{action.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
