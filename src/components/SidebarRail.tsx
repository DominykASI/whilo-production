import { useEffect, useRef, type ReactNode, type Ref } from "react";
import {
  BarChart3,
  CalendarClock,
  Cloud,
  Flag,
  FolderOpen,
  Gauge,
  HardDrive,
  Library,
  ListTodo,
  MoreHorizontal,
  Package,
  Pin,
  PinOff,
  Sheet,
  Sparkles,
  UsersRound,
  Workflow,
  Zap,
} from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { useAdvancedMode } from "@/lib/interface-mode";
import { useCloudFilesReady } from "@/lib/cloud-files";
import { RAIL_CATALOG, toggleRailPinItem, useRailPins, type RailItemId } from "@/lib/rail-pins";
import { toolAllowedInMode, useWhiloMode, type WhiloExperienceMode } from "@/lib/whilo-mode";
import { useStore } from "@/state/store";

import { useHeldMenuMotion } from "./MenuMotion";
import { MENU_HEADING, MENU_ICON, MENU_ROW, MENU_SHEET, MENU_STROKE } from "./menu-recipe";
import { useAutomationsNeedYou } from "@/lib/automations-need-you";

/** Each rail item's glyph, at the stroke the rest of the sidebar uses. */
export const RAIL_ITEM_ICON: Record<RailItemId, typeof Pin> = {
  automations: Zap,
  "team-map": UsersRound,
  workflows: Workflow,
  tasks: ListTodo,
  usage: Gauge,
  library: Library,
  sheets: Sheet,
  "whilo-data": BarChart3,
  plans: Sparkles,
  marketplace: Package,
  "server-cloud": Cloud,
  missions: Flag,
  drive: HardDrive,
  scheduled: CalendarClock,
  files: FolderOpen,
};

/** The guided tour's anchor per rail item: the rows keep the anchors the tour looks for. */
export function railItemTour(id: RailItemId): string | undefined {
  switch (id) {
    case "automations": return "nav-automations";
    case "team-map": return "team-tools";
    case "workflows": return "whilo-workflows";
    case "tasks": return "whilo-tasks";
    case "usage": return "whilo-usage";
    case "library": return "whilo-library";
    case "plans": return "whilo-plans";
    case "marketplace": return "whilo-marketplace";
    case "server-cloud": return "whilo-server-cloud";
    default: return undefined;
  }
}

/** What a rail item is called. Kept beside the icons so the rail, the "More" sheet and the accessible names never drift. */
export function railItemLabel(id: RailItemId): string {
  switch (id) {
    case "team-map": return t("sidebar.nav.teamMap");
    case "workflows": return t("sidebar.nav.workflows");
    case "tasks": return t("sidebar.nav.tasks");
    case "usage": return t("sidebar.nav.usage");
    case "library": return t("sidebar.nav.library");
    case "sheets": return t("sidebar.nav.sheets");
    case "whilo-data": return t("sidebar.nav.data");
    case "plans": return t("sidebar.nav.plans");
    case "marketplace": return t("sidebar.nav.marketplace");
    case "server-cloud": return t("sidebar.nav.serverCloud");
    case "missions": return t("sidebar.nav.missions");
    case "drive": return t("sidebar.nav.drive");
    case "scheduled": return t("sidebar.nav.scheduled");
    case "files": return t("sidebar.nav.files");
    case "automations": return t("sidebar.nav.automations");
  }
}

function railItemIcon(id: RailItemId, size: number): ReactNode {
  const Icon = RAIL_ITEM_ICON[id];
  return <Icon size={size} strokeWidth={MENU_STROKE} aria-hidden="true" />;
}

/** Whether a catalog item shows in this mode. Files also waits for the Cloud's files to be ready, so the rail never
 * offers a door that opens onto nothing. */
export function railItemShown(id: RailItemId, mode: WhiloExperienceMode, filesReady: boolean): boolean {
  if (id === "files") return filesReady && toolAllowedInMode("files", mode);
  return toolAllowedInMode(id, mode);
}

export interface RailAction {
  id: RailItemId;
  label: string;
  active: boolean;
  attention?: boolean;
  run: () => void;
}

/** The rail's catalog with a live action per item, in the catalog's own order. */
export function useRailActions(): RailAction[] {
  const { state, dispatch } = useStore();
  const automationsNeedYou = useAutomationsNeedYou();
  return RAIL_CATALOG.map((id): RailAction => {
    switch (id) {
      case "automations":
        return { id, label: railItemLabel(id), active: state.activeView === "routines", attention: automationsNeedYou, run: () => dispatch({ type: "showRoutines", view: "list" }) };
      case "team-map":
        return { id, label: railItemLabel(id), active: state.activeView === "team-map", run: () => dispatch({ type: "showTeamMap" }) };
      case "files":
        return { id, label: railItemLabel(id), active: state.activeView === "files", run: () => dispatch({ type: "showFiles" }) };
      case "workflows":
      case "tasks":
      case "usage":
      case "library":
      case "sheets":
      case "whilo-data":
      case "plans":
      case "marketplace":
      case "server-cloud":
      case "missions":
      case "drive":
      case "scheduled": {
        const surface = id;
        return { id, label: railItemLabel(id), active: state.activeView === surface, run: () => dispatch({ type: "showSurface", surface }) };
      }
    }
  });
}

/** A rail item's row in the "More" sheet: the item itself, plus the pin that keeps it on the rail. Mirrors OpenBot, where
 * the row navigates and the pin toggles alone (its own checkbox role, `aria-checked`, and a turned pin when held). */
function RailRow({ action, pinned, onClose }: { action: RailAction; pinned: boolean; onClose: () => void }) {
  return (
    <div className={cn(MENU_ROW, "gap-1 pe-0.5")} data-rail-row={action.id}>
      <button
        type="button"
        role="menuitem"
        data-rail-goto={action.id}
        aria-current={action.active ? "page" : undefined}
        onClick={action.run}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <span className={cn(MENU_ICON, "relative flex size-4 items-center justify-center")}>
          {railItemIcon(action.id, 16)}
          {action.attention && <span aria-hidden="true" data-testid="rail-row-attention" className="absolute -right-0.5 -top-0.5 size-1.5 rounded-full bg-danger" />}
        </span>
        <span className="min-w-0 flex-1 truncate text-[13px] text-ink">{action.label}</span>
      </button>
      <button
        type="button"
        role="menuitemcheckbox"
        aria-checked={pinned}
        aria-label={t(pinned ? "sidebar.rail.unpin" : "sidebar.rail.pin", { name: action.label })}
        title={t(pinned ? "sidebar.rail.unpin" : "sidebar.rail.pin", { name: action.label })}
        data-rail-pin={action.id}
        data-rail-pinned={pinned ? "" : undefined}
        onClick={() => { toggleRailPinItem(action.id); onClose(); }}
        className={cn(
          "grid size-7 shrink-0 place-items-center rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
          pinned ? "text-accent hover:bg-accent/12" : "text-ink-tertiary hover:bg-ink/[0.06] hover:text-ink",
        )}
      >
        {pinned ? <Pin size={15} strokeWidth={MENU_STROKE} aria-hidden="true" /> : <PinOff size={15} strokeWidth={MENU_STROKE} aria-hidden="true" />}
      </button>
    </div>
  );
}

function RailPinSheetItems({ anchor, motionClassName, exitProps, sheetRef, onClose, onManage }: {
  anchor: { x: number; y: number };
  motionClassName?: string;
  exitProps?: { inert?: boolean; "aria-hidden"?: boolean };
  sheetRef?: Ref<HTMLDivElement>;
  onClose: () => void;
  onManage?: () => void;
}) {
  const actions = useRailActions();
  const mode = useWhiloMode();
  const filesReady = useCloudFilesReady();
  const pinned = useRailPins();
  const items = actions.filter((action) => railItemShown(action.id, mode, filesReady));
  // The trigger sits at the foot of a tall sidebar, so the sheet would run off the bottom. Keep it on screen: clamp its
  // top to the viewport and cap its height, scrolling the rows when the window is short.
  const estimated = 44 + items.length * 34 + 8;
  const available = Math.max(160, window.innerHeight - 16);
  const height = Math.min(estimated, available);
  const top = Math.max(8, Math.min(anchor.y, window.innerHeight - height - 8));
  const left = Math.max(8, anchor.x);

  return (
    <div
      role="menu"
      aria-label={t("sidebar.rail.manage")}
      data-rail-pin-sheet
      ref={sheetRef}
      style={{ top, left, maxHeight: height }}
      className={cn("fixed z-50 w-[248px] overflow-y-auto overflow-x-hidden", MENU_SHEET, motionClassName)}
      {...exitProps}
    >
      <div className={cn(MENU_HEADING, "flex items-center justify-between")}>
        <span>{t("sidebar.rail.manage")}</span>
        {onManage && <button type="button" className="text-[11px] font-medium text-accent hover:underline" onClick={onManage}>{t("sidebar.rail.hint")}</button>}
      </div>
      <div className="flex flex-col gap-0.5">
        {items.map((action) => <RailRow key={action.id} action={action} pinned={pinned.includes(action.id)} onClose={onClose} />)}
      </div>
    </div>
  );
}

/** The "More" sheet: every rail item the current mode offers, with a pin each. OpenBot's own gesture — the row opens the
 * surface, the pin decides whether it stays on the rail. */
export function RailPinSheet({ open, anchor, onClose, onManage }: {
  open: boolean;
  anchor: { x: number; y: number } | null;
  onClose: () => void;
  onManage?: () => void;
}) {
  const advanced = useAdvancedMode();
  const motion = useHeldMenuMotion(anchor);
  const shown = motion.value;
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest("[data-rail-pin-sheet], [data-rail-more-button]")) return;
      onClose();
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("mousedown", onDown, true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", onClose);
    return () => {
      window.removeEventListener("mousedown", onDown, true);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", onClose);
    };
  }, [open, onClose]);

  if (!motion.shown || !shown || !advanced) return null;
  return (
    <RailPinSheetItems
      anchor={shown}
      motionClassName={motion.className}
      exitProps={motion.exitProps}
      sheetRef={ref}
      onClose={onClose}
      onManage={onManage}
    />
  );
}

/** The button that opens the sheet, drawn at the foot of the rail (beside the pinned items) and in the rows list. */
export function RailMoreButton({ onOpen, open, inline = false }: { onOpen: (from: HTMLElement) => void; open: boolean; inline?: boolean }) {
  const label = t("sidebar.rail.manage");
  return (
    <button
      type="button"
      data-rail-more-button
      data-tour="nav-rail-more"
      aria-haspopup="menu"
      aria-expanded={open}
      aria-label={label}
      title={label}
      onClick={(event) => onOpen(event.currentTarget)}
      className={cn(
        "relative flex items-center rounded-xl transition-colors",
        inline ? "w-full min-h-9 gap-3 px-3 py-1.5 text-left" : "size-9 shrink-0 justify-center",
        open ? "bg-raised text-accent" : "text-ink-secondary hover:bg-raised/50 hover:text-ink",
      )}
    >
      <MoreHorizontal size={inline ? 18 : 20} strokeWidth={MENU_STROKE} aria-hidden="true" />
      {inline && <span className="flex-1 truncate text-[14px] font-medium leading-5">{label}</span>}
    </button>
  );
}

/** The open sheet's anchor: measured from the trigger so the menu lands where it was asked for, within the window. */
export function railSheetAnchor(from: HTMLElement, above = false): { x: number; y: number } {
  const box = from.getBoundingClientRect();
  const width = 248;
  const x = Math.min(box.left, Math.max(8, window.innerWidth - width - 8));
  const y = above ? Math.max(8, box.top - 8 - 8 * 40) : box.bottom + 6;
  return { x, y };
}
