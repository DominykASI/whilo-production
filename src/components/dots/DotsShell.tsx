import { useMemo, useState } from "react";
import { Cloud, MonitorSmartphone } from "lucide-react";

import { t } from "@/lib/i18n";
import { useStore, type Bot } from "@/state/store";
import { useShowThreads } from "@/lib/thread-preferences";
import { openBot } from "@/state/thread-navigation";
import { DotsRail } from "./DotsRail";
import { DotsSectionNav } from "./DotsSectionNav";
import {
  DOTS_SECTION_SLOTS,
  DOTS_SECTIONS,
  DotsShellContext,
  type DotsSectionId,
  type DotsShellHandlers,
} from "./dots-config";
import "./dots-shell.css";

export interface DotsShellProps {
  /** The section the canvas opens on. The rail's Agents entry is the home. */
  initialSection?: DotsSectionId;
}

/**
 * The Dots-mode shell: the openbot.run frame inside Whilo — an icon rail of
 * agents with status dots, a labelled section list, and the main canvas the
 * section registry mounts into. Everything reads the live store; sections
 * without a landed page render the honest connect-or-buy placeholder.
 */
export function DotsShell({ initialSection = "agents" }: DotsShellProps) {
  const { state, dispatch } = useStore();
  const showThreads = useShowThreads();
  const [activeId, setActiveId] = useState<DotsSectionId>(initialSection);

  const agents = useMemo(() => state.bots.filter((bot) => !bot.hidden), [state.bots]);
  const hydrated = state.hydrated === true;
  const connected = state.connected === true;
  const offline = hydrated && !connected;

  const handlers = useMemo<DotsShellHandlers>(
    () => ({
      connected,
      hydrated,
      onConnectComputer: () => dispatch({ type: "toggleAppSettings", open: true, section: "desktopWorkspaces" }),
      onBuyCloud: () => dispatch({ type: "openCloudAdd", source: "app_settings" }),
    }),
    [connected, hydrated, dispatch],
  );

  const selectSection = (id: DotsSectionId) => {
    setActiveId(id);
    void DOTS_SECTION_SLOTS[id].preload().catch(() => {});
  };

  const selectAgent = (bot: Bot) => {
    openBot(dispatch, bot, showThreads);
    setActiveId("agents");
  };

  const Slot = DOTS_SECTION_SLOTS[activeId];

  return (
    <DotsShellContext.Provider value={handlers}>
      <div className="dots-shell" data-dots-shell>
        <DotsRail
          agents={agents}
          queued={state.pendingQueued ?? {}}
          selectedAgentId={activeId === "agents" ? state.selectedId : null}
          onSelectAgent={selectAgent}
          onNewAgent={() => dispatch({ type: "newBot" })}
        />
        <DotsSectionNav sections={DOTS_SECTIONS} activeId={activeId} onSelect={selectSection} />
        <main className="dots-canvas">
          {offline && (
            <div className="dots-offline" role="status">
              <span className="dots-offline-text">
                <strong>{t("dots.shell.offline.title")}</strong>
                {" · "}
                {t("dots.shell.offline.body")}
              </span>
              <span className="dots-offline-actions">
                <button type="button" className="dots-btn dots-btn-primary dots-btn-sm" onClick={handlers.onConnectComputer}>
                  <MonitorSmartphone size={14} strokeWidth={1.75} aria-hidden="true" />
                  {t("dots.shell.connect")}
                </button>
                <button type="button" className="dots-btn dots-btn-sm" onClick={handlers.onBuyCloud}>
                  <Cloud size={14} strokeWidth={1.75} aria-hidden="true" />
                  {t("dots.shell.buyCloud")}
                </button>
              </span>
            </div>
          )}
          <div className="dots-canvas-body">
            <Slot />
          </div>
        </main>
      </div>
    </DotsShellContext.Provider>
  );
}
