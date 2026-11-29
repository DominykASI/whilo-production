import { useSyncExternalStore } from "react";

/** The `code` on a refused cloud-computer start, `409 { error, code }`: this must match
 * `CLOUD_QUOTA_CODE` in server/cloud-quota.ts, which the server sends on the wire. */
export const CLOUD_QUOTA_CODE = "cloud_quota";

export function isCloudQuotaRefusal(error: unknown): boolean {
  return (error as { body?: { code?: unknown } } | null | undefined)?.body?.code === CLOUD_QUOTA_CODE;
}

/** The `/api/computers/usage` `cloudQuota` field (server/routes/computer-usage.ts → server/cloud-quota.ts status). */
export interface CloudQuotaStatus {
  month: string;
  resetsAt: string;
  usedMinutes: number;
  tier: string | null;
  allowance: { hoursPerMonth: number; concurrent: number } | null;
  awake: number | null;
}

export type CloudQuotaReason = "hours" | "awake" | "generic";

/** Which ceiling the refusal hit, read from the home's own count — the same numbers the server enforces. */
export function cloudQuotaReason(status: CloudQuotaStatus | null | undefined): CloudQuotaReason {
  const plan = status?.allowance;
  if (!status || !plan) return "generic";
  if (status.usedMinutes >= plan.hoursPerMonth * 60) return "hours";
  if (status.awake !== null && status.awake >= plan.concurrent) return "awake";
  return "generic";
}

let open = false;
const listeners = new Set<() => void>();
function setOpen(next: boolean): void {
  if (open === next) return;
  open = next;
  for (const listener of listeners) listener();
}

export const cloudQuotaOfferShown = () => open;
export const showCloudQuotaOffer = () => setOpen(true);
export const closeCloudQuotaOffer = () => setOpen(false);

export function useCloudQuotaOfferOpen(): boolean {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, cloudQuotaOfferShown);
}
