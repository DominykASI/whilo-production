// Stripe over plain fetch: checkout sessions and webhook signature checks. No SDK — the surface used here is
// three endpoints, and the `stripe` package is not a dependency. The secret key and webhook secret come only
// from the environment; nothing here is ever logged.
import { createHmac, timingSafeEqual } from "node:crypto";

export const STRIPE_API = "https://api.stripe.com";
/** Stripe's own replay window for webhook signatures. */
export const WEBHOOK_TOLERANCE_SECONDS = 300;

export interface StripeEnv {
  secretKey: string;
  webhookSecret: string | null;
}

export function stripeEnv(env: NodeJS.ProcessEnv = process.env): StripeEnv | null {
  const secretKey = env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) return null;
  return { secretKey, webhookSecret: env.STRIPE_WEBHOOK_SECRET?.trim() || null };
}

export interface CheckoutSessionParams {
  mode: "subscription" | "payment";
  successUrl: string;
  cancelUrl: string;
  /** Our buyer key, echoed back on the session and its metadata. */
  clientReferenceId: string;
  customerEmail?: string | null;
  /** Stable catalog key (`plan-individual-pro-plus-month`, `credits-l`, …); travels in metadata and
   * subscription/payment intent metadata so the webhook can grant without re-resolving the price. */
  productKey: string;
  productName: string;
  /** `price` (a Stripe Price id from STRIPE_PRICE_<KEY>) or inline `price_data`. */
  priceId?: string | null;
  unitAmount: number;
  currency?: string;
  /** Subscription interval for `mode: "subscription"`. */
  interval?: "month" | "year" | null;
  /** Payment-mode quantity (cloud-hours packs sell N hours at a per-hour price). */
  quantity?: number;
  metadata?: Record<string, string>;
}

export interface CheckoutSession {
  id: string;
  url: string | null;
}

function formEncode(params: Record<string, string | number | undefined>): string {
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    body.set(key, String(value));
  }
  return body.toString();
}

/** POST /v1/checkout/sessions. Throws with Stripe's `error.message` on refusal; the key never appears in it. */
export async function createCheckoutSession(
  env: StripeEnv,
  params: CheckoutSessionParams,
  fetchImpl: typeof fetch = fetch,
): Promise<CheckoutSession> {
  // Stripe reads bracket nesting: the `][` inside each key closes price_data's bracket and opens the next
  // level, so `line_items[0][${k}]` becomes `line_items[0][price_data][unit_amount]` etc.
  const lineItem: Record<string, string | number> = params.priceId
    ? { price: params.priceId, quantity: params.quantity ?? 1 }
    : {
        quantity: params.quantity ?? 1,
        "price_data][currency": params.currency ?? "usd",
        "price_data][unit_amount": params.unitAmount,
        "price_data][product_data][name": params.productName,
        ...(params.interval ? { "price_data][recurring][interval": params.interval } : {}),
      };
  const metadata = { whilo_product: params.productKey, ...params.metadata };
  const form: Record<string, string | number | undefined> = {
    mode: params.mode,
    success_url: params.successUrl,
    cancel_url: params.cancelUrl,
    client_reference_id: params.clientReferenceId,
    ...Object.fromEntries(Object.entries(lineItem).map(([k, v]) => [`line_items[0][${k}]`, v])),
    "metadata[whilo_product]": params.productKey,
    "payment_intent_data[metadata][whilo_product]": params.productKey,
    "subscription_data[metadata][whilo_product]": params.productKey,
    ...(params.customerEmail ? { customer_email: params.customerEmail } : {}),
    ...(params.mode === "payment" ? { customer_creation: "always" } : {}),
  };
  for (const [key, value] of Object.entries(metadata)) {
    if (key === "whilo_product") continue;
    form[`metadata[${key}]`] = value;
    form[`payment_intent_data[metadata][${key}]`] = value;
    form[`subscription_data[metadata][${key}]`] = value;
  }
  const response = await fetchImpl(`${STRIPE_API}/v1/checkout/sessions`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.secretKey}`,
      "content-type": "application/x-www-form-urlencoded",
      "stripe-version": "2025-09-30.clover",
    },
    body: formEncode(form),
    signal: AbortSignal.timeout(20_000),
  });
  const body = (await response.json().catch(() => null)) as { id?: string; url?: string; error?: { message?: string } } | null;
  if (!response.ok || !body?.id) {
    throw new Error(body?.error?.message ?? `Stripe checkout failed (${response.status})`);
  }
  return { id: body.id, url: typeof body.url === "string" ? body.url : null };
}

/** Stripe webhook signature: `Stripe-Signature: t=<unix>,v1=<hmac-sha256(t.payload)>`, possibly several v1. */
export function verifyWebhookSignature(
  payload: string,
  header: string | null | undefined,
  secret: string,
  now: number = Date.now(),
  toleranceSeconds: number = WEBHOOK_TOLERANCE_SECONDS,
): boolean {
  if (!header) return false;
  let timestamp: string | null = null;
  const signatures: string[] = [];
  for (const part of header.split(",")) {
    const [name, value] = part.split("=", 2);
    if (name === "t") timestamp = value ?? null;
    else if (name === "v1" && value) signatures.push(value);
  }
  if (!timestamp || !/^\d+$/.test(timestamp) || signatures.length === 0) return false;
  const age = Math.abs(Math.floor(now / 1000) - Number(timestamp));
  if (age > toleranceSeconds) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${payload}`, "utf8").digest();
  return signatures.some((signature) => {
    if (!/^[0-9a-f]{64}$/i.test(signature)) return false;
    const given = Buffer.from(signature, "hex");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

export interface StripeEvent {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
}

export function parseStripeEvent(payload: string): StripeEvent | null {
  try {
    const parsed = JSON.parse(payload) as StripeEvent;
    if (typeof parsed?.id !== "string" || typeof parsed?.type !== "string" || !parsed.data || typeof parsed.data.object !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}
