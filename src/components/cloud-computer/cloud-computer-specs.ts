import type { CloudBackend } from "../../../shared/wire";

/** What a cloud desktop's plan tier buys it, per provider. Sizes mirror the
 * server's own picks: server/boat.ts `boatTypeForTier` + docs.boat.dev/machines,
 * and server/daytona.ts `daytonaSnapshotForTier` + Daytona's snapshot table
 * (daytona-small 1/1/3, daytona-medium 2/4/8, daytona-large 4/8/10). A tier the
 * table does not name gets the provider's default — the same fallback the
 * server applies. */
export interface CloudComputerSpec {
  cpus: number;
  memoryGb: number;
  storageGb: number;
}

const BOAT_SPEC_BY_TIER: Record<string, CloudComputerSpec> = {
  starter: { cpus: 2, memoryGb: 4, storageGb: 51 },
  personal: { cpus: 4, memoryGb: 8, storageGb: 51 },
  pro: { cpus: 8, memoryGb: 16, storageGb: 111 },
  max: { cpus: 16, memoryGb: 32, storageGb: 251 },
  team: { cpus: 16, memoryGb: 32, storageGb: 251 },
  business: { cpus: 16, memoryGb: 32, storageGb: 251 },
};
/** `boatTypeForTier` returns undefined for an unnamed tier; Boat's API then
 * creates the `default` size (4 vCPU / 8 GB / 51 GB). */
const BOAT_DEFAULT_SPEC: CloudComputerSpec = { cpus: 4, memoryGb: 8, storageGb: 51 };

const DAYTONA_SPEC_BY_TIER: Record<string, CloudComputerSpec> = {
  starter: { cpus: 1, memoryGb: 1, storageGb: 3 },
  personal: { cpus: 2, memoryGb: 4, storageGb: 8 },
  pro: { cpus: 4, memoryGb: 8, storageGb: 10 },
  max: { cpus: 4, memoryGb: 8, storageGb: 10 },
  team: { cpus: 4, memoryGb: 8, storageGb: 10 },
  business: { cpus: 4, memoryGb: 8, storageGb: 10 },
};
/** `daytonaSnapshotForTier` falls back to `daytona-small` (1 vCPU / 1 GiB / 3 GiB). */
const DAYTONA_DEFAULT_SPEC: CloudComputerSpec = { cpus: 1, memoryGb: 1, storageGb: 3 };

/** The machine's real size for the plan tier the server last named. `null` for
 * a backend no plan sizes (the person's own VPS); the provider default for a
 * tier the tables do not name, matching what provisioning would create. */
export function cloudComputerSpec(backend: CloudBackend | undefined, tier: string | null | undefined): CloudComputerSpec | null {
  if (backend === "vps") return null;
  if (backend === "daytona") return (tier && DAYTONA_SPEC_BY_TIER[tier]) || DAYTONA_DEFAULT_SPEC;
  return (tier && BOAT_SPEC_BY_TIER[tier]) || BOAT_DEFAULT_SPEC;
}
