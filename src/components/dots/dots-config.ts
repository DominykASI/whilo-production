import { createContext, createElement, type ReactNode } from "react";
import {
  Bot,
  CalendarDays,
  ChartArea,
  Coins,
  ContactRound,
  Cpu,
  LibraryBig,
  MessagesSquare,
  Waypoints,
  type LucideIcon,
} from "lucide-react";

import { lazyScreen, type LazyScreen } from "@/components/lazy-screens";
import type { LocaleKey } from "@/locales";

/**
 * The Dots shell's section registry: the openbot.run page list ported onto
 * Whilo's own surfaces. `DOTS_SECTIONS` is metadata only (id, label key,
 * icon); `DOTS_SECTION_SLOTS` holds the lazy page each id mounts. A section
 * whose page has not landed yet mounts `dotsSectionPlaceholder`, which reads
 * the shell context and offers the honest connect-or-buy path instead of a
 * dead panel. Lanes filling a section replace the slot's load target — the
 * registry shape stays put.
 */
export type DotsSectionId =
  | "agents"
  | "workflows"
  | "topics"
  | "agenda"
  | "usage"
  | "library"
  | "providers"
  | "crm"
  | "plans";

export interface DotsSection {
  id: DotsSectionId;
  /** i18n key for the nav label. Reuses the page's own title key where one exists. */
  labelKey: LocaleKey;
  icon: LucideIcon;
}

export const DOTS_SECTIONS: readonly DotsSection[] = [
  { id: "agents", labelKey: "dots.shell.agents", icon: Bot },
  { id: "workflows", labelKey: "dots.wf.title", icon: Waypoints },
  { id: "topics", labelKey: "dots.shell.topics", icon: MessagesSquare },
  { id: "agenda", labelKey: "dots.ag.title", icon: CalendarDays },
  { id: "usage", labelKey: "dots.us.title", icon: ChartArea },
  { id: "library", labelKey: "dots.lb.title", icon: LibraryBig },
  { id: "providers", labelKey: "dots.pv.title", icon: Cpu },
  { id: "crm", labelKey: "dots.cr.title", icon: ContactRound },
  { id: "plans", labelKey: "dots.shell.plans", icon: Coins },
];

export function dotsSection(id: DotsSectionId): DotsSection {
  const section = DOTS_SECTIONS.find((entry) => entry.id === id);
  if (!section) throw new Error(`unknown dots section: ${id}`);
  return section;
}

/** What the shell knows that a placeholder page needs: whether a host is
 * connected, and the two honest ways forward when it is not. Real pages
 * ignore this; they read the store themselves. */
export interface DotsShellHandlers {
  connected: boolean;
  hydrated: boolean;
  onConnectComputer: () => void;
  onBuyCloud: () => void;
}

export const DotsShellContext = createContext<DotsShellHandlers | null>(null);

/** The slot a section mounts while its page has not landed: the honest
 * connect-or-buy placeholder. Lanes swap the id's entry in
 * `DOTS_SECTION_SLOTS` for their real page when it ships. */
export function dotsPlaceholderSlot(section: DotsSection) {
  return lazyScreen(`DotsPlaceholder-${section.id}`, () =>
    import("./DotsSectionPlaceholder").then((m) => m.dotsSectionPlaceholder(section)));
}

/** Plans wraps the shared PlansPage so its buy/choose buttons stay wired to
 * the store's cloud checkout instead of rendering dead controls. */
const DotsPlansSlot = lazyScreen("DotsPlans", async () => {
  const [{ PlansPage }, { useStore }, { cloudTierForPlan }] = await Promise.all([
    import("@/components/plans/PlansPage"),
    import("@/state/store"),
    import("@/lib/cloud-plan"),
  ]);
  return function DotsPlansView(): ReactNode {
    const { dispatch } = useStore();
    return createElement(PlansPage, {
      onChoose: (planId: string) =>
        dispatch({
          type: "openCloudAdd",
          source: "app_settings",
          ...(cloudTierForPlan(planId) ? { tier: cloudTierForPlan(planId)! } : {}),
        }),
      onOpenServerCloud: () => dispatch({ type: "showSurface", surface: "server-cloud" }),
      onBuyCloud: (tier: string) => dispatch({ type: "openCloudAdd", source: "app_settings", tier }),
    });
  };
});

export const DOTS_SECTION_SLOTS: Record<DotsSectionId, LazyScreen<object>> = {
  agents: lazyScreen("DotsAgents", async () => (await import("./bots/BotsPage")).BotsPage),
  workflows: lazyScreen("DotsWorkflows", async () => (await import("./workflows/WorkflowsPage")).WorkflowsPage),
  topics: lazyScreen("DotsTopics", async () => (await import("./topics/TopicsPage")).TopicsPage),
  agenda: lazyScreen("DotsAgenda", async () => (await import("./agenda/AgendaPage")).DotsAgendaPage),
  usage: lazyScreen("DotsUsage", async () => (await import("./usage/UsagePage")).UsagePage),
  library: lazyScreen("DotsLibrary", async () => (await import("./library/LibraryPage")).LibraryPage),
  providers: lazyScreen("DotsProviders", async () => (await import("./providers/ProvidersPage")).ProvidersPage),
  crm: lazyScreen("DotsCrm", async () => (await import("./crm/CrmPage")).CrmPage),
  plans: DotsPlansSlot,
};
