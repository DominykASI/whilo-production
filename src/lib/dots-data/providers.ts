// AI providers for the dots surfaces: engine instances (GET /api/instances), the connected-apps
// inventory (GET /api/connectors/*) and plan usage windows (./usage.ts fetchPlanUsage).
// InstanceInfo is the store's wire type; the connector card mirrors server/composio.ts ToolkitCard.
import type { InstanceInfo } from "@/state/store";
import { dotsApi, invalidShape } from "./errors";

export interface ProviderInstancesAnswer {
  instances: InstanceInfo[];
}

/** Every configured engine instance with its sign-in snapshot and model list. */
export async function fetchProviderInstances(): Promise<InstanceInfo[]> {
  const answer = await dotsApi<ProviderInstancesAnswer>("/api/instances");
  if (!Array.isArray(answer?.instances)) throw invalidShape("provider instances");
  return answer.instances;
}

/** One connector toolkit card — mirrors ToolkitCard in server/composio.ts. */
export interface ConnectorToolkit {
  slug: string;
  label: string;
  blurb: string;
  logo: string | null;
  noAuth?: boolean;
  domain: string | null;
  categories?: string[];
}

export interface ConnectorCatalogAnswer {
  configured: boolean;
  mode?: string;
  setup?: unknown;
  source?: "api" | "curated";
  cards: ConnectorToolkit[];
  pagination?: unknown;
}

/** The app catalog (Composio toolkits, or the curated fallback when Composio is not configured). */
export async function fetchConnectorCatalog(): Promise<ConnectorCatalogAnswer> {
  const answer = await dotsApi<ConnectorCatalogAnswer>("/api/connectors/catalog");
  if (!answer || !Array.isArray(answer.cards)) throw invalidShape("connector catalog");
  return { ...answer, configured: answer.configured === true };
}

export interface ConnectedAppsAnswer {
  configured: boolean;
  credentialStore?: string;
  inventoryComplete?: boolean;
  services: Record<string, unknown>;
}

/** Which connector services this workspace has actually authorized. */
export async function fetchConnectedApps(): Promise<ConnectedAppsAnswer> {
  const answer = await dotsApi<ConnectedAppsAnswer>("/api/connectors/connected");
  if (!answer || typeof answer.services !== "object" || answer.services === null) throw invalidShape("connected apps");
  return { ...answer, configured: answer.configured === true, services: answer.services };
}
