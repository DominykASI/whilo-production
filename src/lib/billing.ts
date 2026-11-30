// The app's side of server/billing.ts + server/routes/billing.ts: what this install sells through Stripe,
// the buyer's granted state, and the checkout hand-off. Everything is env-driven on the server; when
// STRIPE_SECRET_KEY is unset the products call reports `enabled: false` and the UI falls back to the
// existing cloud-add flow.
import { api, ApiError } from "@/state/api";

export interface BillingProduct {
  key: string;
  kind: "plan" | "credits" | "cloud" | "cloud-hours";
  label: string;
  mode: "subscription" | "payment";
  interval: "month" | "year" | null;
  unitAmount: number;
  currency: string;
  credits: number | null;
  plan: { id: string; tierId: string | null } | null;
  cloudTier: string | null;
  hoursPerUnit: number | null;
  priceConfigured: boolean;
}

export interface BillingState {
  enabled: boolean;
  plan: { productKey: string; status: string; interval: string | null; currentPeriodEnd: number | null } | null;
  credits: number;
  cloud: { tier: string | null; status: string; currentPeriodEnd: number | null; purchasedMinutes: number };
  purchases: Array<{ sessionId: string; productKey: string; at: number; status: string; amount: number | null }>;
}

export async function billingProducts(): Promise<{ enabled: boolean; products: BillingProduct[] }> {
  return api("/api/billing/products", { method: "GET" });
}

export async function billingState(): Promise<BillingState> {
  return api("/api/billing/state", { method: "GET" });
}

/** Starts a Stripe Checkout and sends the browser there; resolves to the hosted URL without navigating
 * (the caller decides — window.location for a real purchase). */
export async function startCheckout(product: string, quantity = 1): Promise<string> {
  const answer = await api<{ url: string }>("/api/billing/checkout", {
    method: "POST",
    body: JSON.stringify({ product, quantity }),
  });
  return answer.url;
}

/** The product key a plan card sells for the picked credit tier and billing period, matching
 * server/billing.ts (`plan-<planId>-<tierId>-<month|year>`); null for plans sold by conversation. */
export function planProductKey(planId: string, tierId: string | null, annual: boolean): string | null {
  if (!tierId) return null;
  return `plan-${planId}-${tierId}-${annual ? "year" : "month"}`;
}

/** The product key a rental tier sells for `hours` hours, matching `cloud-hours-<rental id>`. */
export function rentalHoursProductKey(rentalId: string): string {
  return `cloud-hours-${rentalId}`;
}

/** True when checkout failed because this server has no Stripe keys — the signal to use the old flow. */
export function billingNotConfigured(error: unknown): boolean {
  return error instanceof ApiError && error.status === 503;
}

/** The Stripe catalog product a cloud tier sells (`cloud-<tier>`), when this server has billing on and
 * the tier is one the catalog carries; null means the caller should send the person to the Plans page. */
export async function cloudTierProduct(tier: string): Promise<BillingProduct | null> {
  const catalog = await billingProducts().catch(() => null);
  if (!catalog?.enabled) return null;
  return catalog.products.find((product) => product.kind === "cloud" && product.cloudTier === tier) ?? null;
}

/** The `?checkout=` Stripe returns with: success (session id for a later state refresh) or cancel. */
export function checkoutReturn(): { status: "success" | "cancel"; sessionId: string | null } | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const status = params.get("checkout");
  if (status !== "success" && status !== "cancel") return null;
  return { status, sessionId: params.get("session_id") };
}

export function clearCheckoutReturn(): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has("checkout")) return;
  url.searchParams.delete("checkout");
  url.searchParams.delete("session_id");
  window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
}
