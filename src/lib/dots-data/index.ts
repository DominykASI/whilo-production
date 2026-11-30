// Dots-mode data layer: typed clients over the existing /api surface. Every function resolves
// with real server data or throws DotsDataError (./errors) — components render the kind as an
// empty/error state. No mocks, no fixtures.
export { DotsDataError, invalidShape, toDotsDataError, dotsApi } from "./errors";
export type { DotsDataErrorKind } from "./errors";

export { fetchAgentRoster, agentById, agentThreads, channelThreads, createAgentThread } from "./agents";
export type { AgentRoster, NewAgentThread } from "./agents";

export { fetchThreadMessages, markAgentThreadRead, markChannelRead, openAgentThread, openChannelThread } from "./threads";
export type { ThreadMessagePage, ThreadMessagesQuery } from "./threads";

export {
  USAGE_GROUP_BYS, fetchUsageSummary, usageCsvPath, fetchUsageTraces, fetchPlanUsage, fetchCredits,
} from "./usage";
export type {
  UsageGroupBy, UsageGroup, UsageSummary, UsageSummaryAnswer, UsageRange, UsageTracesQuery,
  PlanWindow, PlanSpend, PlanExtra, PlanModelUsage, PlanProvider, PlanUsageReport,
} from "./usage";
export type { BillingState, BillingProduct } from "@/lib/billing";

export { fetchProviderInstances, fetchConnectorCatalog, fetchConnectedApps } from "./providers";
export type { ProviderInstancesAnswer, ConnectorToolkit, ConnectorCatalogAnswer, ConnectedAppsAnswer } from "./providers";

export {
  fetchSkillsLibrary, fetchSkillText, patchLibrarySkill, importLibrarySkill, assignBotSkills,
  fetchOrgLibrary, fetchOrgLibrarySkills, fetchTeamLibraryCatalog, fetchDriveDocs,
} from "./library";
export type { LibrarySkillPatch, OrgLibrarySkillsAnswer, DriveDocsAnswer } from "./library";

export { fetchRoutines } from "./schedule";
export type { RoutinesAnswer, RoutinesQuery } from "./schedule";

export { fetchToday, fetchNeedsYou, fetchInbox } from "./attention";
export type { NeedsYouAnswer } from "./attention";
