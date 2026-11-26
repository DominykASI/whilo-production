import { Globe, Puzzle } from "lucide-react";
import { useState, type ReactNode } from "react";

import { cn } from "@/lib/cn";
import { useAutomationsNeedYou } from "@/lib/automations-need-you";
import { useCloudFilesReady } from "@/lib/cloud-files";
import { t } from "@/lib/i18n";
import { useAdvancedMode } from "@/lib/interface-mode";
import { RAIL_CATALOG, useRailPins } from "@/lib/rail-pins";
import { useSidebarToolsLayout, type SidebarDensity } from "@/lib/sidebar-preferences";
import { useWhiloMode } from "@/lib/whilo-mode";
import { useWebPanels } from "@/lib/web-panel-preferences";
import { useStore } from "@/state/store";

import { MENU_STROKE } from "./menu-recipe";
import { RAIL_ITEM_ICON, RailMoreButton, RailPinSheet, railItemLabel, railItemShown, railItemTour, railSheetAnchor } from "./SidebarRail";
import { SidebarSectionHeader } from "./SidebarSectionHeader";
import { UpdateIndicator } from "./UpdateIndicator";


function NavRow({
  id,
  label,
  icon,
  active = false,
  attention = false,
  iconsOnly,
  rail = false,
  tourId,
  onClick,
}: {
  id: string;
  label: string;
  icon: (active: boolean) => ReactNode;
  active?: boolean;
  attention?: boolean;
  iconsOnly: boolean;
  rail?: boolean;
  tourId?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-tour={tourId}
      data-sidebar-nav={id}
      onClick={onClick}
      aria-label={iconsOnly ? label : undefined}
      title={iconsOnly ? label : undefined}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex items-center rounded-xl transition-colors",
        rail ? "size-9 shrink-0 justify-center" : iconsOnly ? "mx-auto size-[46px] shrink-0 justify-center" : "w-full min-h-9 gap-3 px-3 py-1.5 text-left",
        active ? "bg-raised text-ink" : "text-ink hover:bg-raised/50",
      )}
    >
      {icon(active)}
      {!iconsOnly && <span className="flex-1 truncate text-[14px] font-medium leading-5">{label}</span>}
      {attention && (
        <span
          data-testid="routines-attention"
          className={cn("size-2 shrink-0 rounded-full bg-danger", iconsOnly && (rail ? "absolute right-1 top-1" : "absolute right-2 top-2"))}
        />
      )}
    </button>
  );
}

export function SidebarAppsButton() {
  const { state, dispatch } = useStore();
  const label = t("sidebar.nav.apps");
  return (
    <button
      type="button"
      data-tour="nav-apps"
      data-sidebar-nav="apps"
      onClick={() => dispatch({ type: "togglePlugins", open: true })}
      aria-label={label}
      title={label}
      aria-pressed={state.pluginsOpen}
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-xl transition-colors",
        state.pluginsOpen ? "bg-raised text-accent" : "text-ink-secondary hover:bg-raised/50 hover:text-ink",
      )}
    >
      <Puzzle size={18} />
    </button>
  );
}

/** An unseen failed run of an automation the Automations page lists (the same list, so opening it clears the dot), or an
 * app trigger in trouble. Lives in its own module and is re-exported here, so the rail, the mobile bar and the profile
 * menu keep sharing the one dot. */
export { useAutomationsNeedYou };

export function SidebarBottomButtons() {
  return (
    <div data-sidebar-bottom-buttons="" className="flex shrink-0 items-center gap-0.5">
      <SidebarAppsButton />
      <UpdateIndicator />
    </div>
  );
}

export function SidebarFooterNav({
  density,
  rail = false,
  collapsed = false,
  onToggleCollapsed,
}: {
  density: SidebarDensity;
  rail?: boolean;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
}) {
  const { state, dispatch } = useStore();
  const advanced = useAdvancedMode();
  const whiloMode = useWhiloMode();
  const webPanels = useWebPanels();
  const filesReady = useCloudFilesReady();
  const pins = useRailPins();
  const iconsOnly = density === "icons";
  const toolsLayout = useSidebarToolsLayout();
  const toolbar = advanced && !iconsOnly && toolsLayout === "toolbar";
  const iconSize = iconsOnly && !rail ? 20 : 18;
  const tone = (active: boolean) => (active ? "text-accent" : "text-ink-secondary");
  const automationsNeedYou = useAutomationsNeedYou();
  const [sheet, setSheet] = useState<{ x: number; y: number } | null>(null);
  const openSheet = (from: HTMLElement) => setSheet(railSheetAnchor(from));
  const closeSheet = () => setSheet(null);

  const appsRow = iconsOnly && <NavRow
    id="apps"
    label={t("sidebar.nav.apps")}
    tourId="nav-apps"
    iconsOnly={iconsOnly}
    rail={rail}
    active={state.pluginsOpen}
    icon={(active) => <Puzzle size={iconSize} className={tone(active)} />}
    onClick={() => dispatch({ type: "togglePlugins", open: true })}
  />;
  if (!advanced && !iconsOnly) return null;
  if (rail) return <nav data-tour="tools" aria-label={t("sidebar.tools")} className="flex flex-col items-center gap-0.5">{appsRow}</nav>;

  // The rail: the pinned items this mode offers, in the catalog's own order. The person curates it through the "More" sheet
  // below, so nothing is frozen behind a flag — a hidden item is one they chose to hide, as in OpenBot's own rail.
  const shown = RAIL_CATALOG.filter((id) => pins.includes(id) && railItemShown(id, whiloMode, filesReady));

  const itemRow = (id: (typeof RAIL_CATALOG)[number]) => (
    <NavRow
      key={id}
      id={id}
      label={railItemLabel(id)}
      tourId={railItemTour(id)}
      iconsOnly={iconsOnly || toolbar}
      active={
        id === "automations" ? state.activeView === "routines"
          : id === "team-map" ? state.activeView === "team-map"
          : id === "files" ? state.activeView === "files"
          : state.activeView === id
      }
      attention={id === "automations" ? automationsNeedYou : undefined}
      icon={(active) => {
        const Icon = RAIL_ITEM_ICON[id];
        return <Icon size={iconSize} strokeWidth={MENU_STROKE} className={tone(active)} />;
      }}
      onClick={
        id === "automations" ? () => dispatch({ type: "showRoutines", view: "list" })
          : id === "team-map" ? () => dispatch({ type: "showTeamMap" })
          : id === "files" ? () => dispatch({ type: "showFiles" })
          : () => dispatch({ type: "showSurface", surface: id })
      }
    />
  );

  const rows = (
    <>
      {shown.map((id) => itemRow(id))}
      {appsRow}
      {advanced && webPanels.map((panel) => (
        <NavRow
          key={panel.id}
          id={`web-panel-${panel.id}`}
          label={panel.name}
          iconsOnly={iconsOnly || toolbar}
          active={state.activeView === "web-panel" && state.webPanelId === panel.id}
          icon={(active) => <Globe size={iconSize} className={tone(active)} />}
          onClick={() => dispatch({ type: "showWebPanel", id: panel.id })}
        />
      ))}
      <RailMoreButton onOpen={openSheet} open={sheet !== null} inline={!iconsOnly && !toolbar} />
    </>
  );

  if (iconsOnly) {
    return <nav data-tour="tools" aria-label={t("sidebar.tools")} className="flex flex-col items-center gap-1">{rows}</nav>;
  }
  return (
    <div data-tour="tools">
      <SidebarSectionHeader
        name={t("sidebar.tools")}
        collapsed={collapsed}
        alert={collapsed && automationsNeedYou}
        onToggle={onToggleCollapsed}
        reorderable={false}
        dragging={false}
      />
      {!collapsed && <nav aria-label={t("sidebar.tools")} className={toolbar ? "flex flex-row gap-1" : "flex flex-col gap-0.5"}>{rows}</nav>}
      <RailPinSheet open={sheet !== null} anchor={sheet} onClose={closeSheet} />
    </div>
  );
}
