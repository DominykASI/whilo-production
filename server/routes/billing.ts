// Billing routes: the catalog and the buyer's state for the purchase UI, checkout session creation that
// hands back Stripe's URL, and the Stripe webhook (mounted before the auth gate — it authenticates by
// signature, not session). Grants are idempotent in server/billing-store.ts.
import type { IncomingMessage, ServerResponse } from "node:http";

import { checkoutQuantity, billingProduct, billingProducts, stripePriceEnv, type BillingProduct } from "../billing.ts";
import type { BillingStore } from "../billing-store.ts";
import { json } from "../harness/http.ts";
import type { RequestAuth } from "../request-auth.ts";
import { createCheckoutSession, parseStripeEvent, verifyWebhookSignature, type StripeEnv } from "../stripe.ts";
import { PASS, type RouteContext, type RouteHandler } from "./table.ts";

export interface BillingRouteDeps {
  store: BillingStore;
  /** Stripe env, read per request so a key added at runtime counts without a restart. */
  env(): StripeEnv | null;
  /** Where Stripe returns the buyer: the app's public base, no trailing slash needed. */
  publicBase(): string | null;
  fetchImpl?: typeof fetch;
}

/** The buyer a purchase belongs to: the signed-in person's email (or session id), else the loopback owner. */
export function billingBuyerKey(auth: RequestAuth): string {
  if (auth.kind === "session") {
    const who = auth.session.email?.trim().toLowerCase() || auth.session.id;
    return `session:${who}`;
  }
  return "local";
}

function wireProduct(product: BillingProduct) {
  return {
    key: product.key,
    kind: product.kind,
    label: product.label,
    mode: product.mode,
    interval: product.interval,
    unitAmount: product.unitAmount,
    currency: product.currency,
    credits: product.credits ?? null,
    plan: product.plan ?? null,
    cloudTier: product.cloudTier ?? null,
    hoursPerUnit: product.hoursPerUnit ?? null,
    priceConfigured: Boolean(stripePriceEnv(product)),
  };
}

export function createBillingRoutes(deps: BillingRouteDeps): RouteHandler {
  const fetchImpl = deps.fetchImpl ?? fetch;
  return async ({ res, path, method, auth, readBody, req, json }: RouteContext) => {
    if (path === "/api/billing/products" && method === "GET") {
      return json(res, 200, {
        enabled: Boolean(deps.env()),
        products: billingProducts().map(wireProduct),
      });
    }
    if (path === "/api/billing/state" && method === "GET") {
      return json(res, 200, { enabled: Boolean(deps.env()), ...deps.store.state(billingBuyerKey(auth)) });
    }
    if (path !== "/api/billing/checkout" || method !== "POST") return PASS;

    const env = deps.env();
    if (!env) return json(res, 503, { error: "Billing is not configured on this server." });
    const body = await readBody(req).catch(() => null);
    const product = typeof body?.product === "string" ? billingProduct(body.product) : null;
    if (!product) return json(res, 400, { error: "Unknown product." });
    const quantity = checkoutQuantity(product, body?.quantity);
    if (quantity === null) return json(res, 400, { error: "Quantity must be a whole number of hours." });

    const buyerKey = billingBuyerKey(auth);
    const email = auth.kind === "session" ? auth.session.email ?? null : null;
    deps.store.checkoutStarted(buyerKey, email);

    const base = (deps.publicBase() ?? `${req.headers.origin ?? `http://${req.headers.host ?? "localhost"}`}`).replace(/\/+$/, "");
    // Stripe must return to the app surface: the public origin can be the marketing root, while this
    // server answers the app at /app as well (index.ts strips the mount), so /app is safe everywhere.
    const appBase = base.endsWith("/app") ? base : `${base}/app`;
    const metadata: Record<string, string> = {};
    if (product.kind === "cloud-hours") {
      metadata.whilo_hours = String(quantity);
      if (product.cloudTier) metadata.whilo_cloud_tier = product.cloudTier;
    }
    try {
      const session = await createCheckoutSession(env, {
        mode: product.mode,
        successUrl: `${appBase}?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${appBase}?checkout=cancel`,
        clientReferenceId: buyerKey,
        customerEmail: email,
        productKey: product.key,
        productName: product.label,
        priceId: stripePriceEnv(product),
        unitAmount: product.unitAmount,
        currency: product.currency,
        interval: product.interval,
        quantity,
        metadata,
      }, fetchImpl);
      if (!session.url) return json(res, 502, { error: "Stripe did not return a checkout page." });
      deps.store.sessionCreated(session.id, buyerKey, product, quantity);
      return json(res, 200, { url: session.url });
    } catch (error) {
      return json(res, 502, { error: error instanceof Error ? error.message : "Stripe checkout failed." });
    }
  };
}

/** Raw body reader for the webhook: signatures cover the exact bytes Stripe sent, so JSON re-encoding
 * would break them. */
function rawBody(req: IncomingMessage, limit = 1_000_000): Promise<Buffer | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let bytes = 0;
    req.on("data", (chunk: Buffer | string) => {
      const buf = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
      bytes += buf.length;
      if (bytes > limit) { req.destroy(); reject(Object.assign(new Error("body too large"), { status: 413 })); return; }
      chunks.push(buf);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

/**
 * POST /api/billing/stripe/webhook — mounted BEFORE the auth gate in index.ts: Stripe cannot hold a
 * session, so the Stripe-Signature header is the whole credential. Answers 503 while STRIPE_WEBHOOK_SECRET
 * is unset so a misconfigured deploy fails loudly instead of silently dropping sales.
 */
export function createBillingWebhook(deps: BillingRouteDeps): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  return async (req, res) => {
    const env = deps.env();
    if (!env?.webhookSecret) {
      json(res, 503, { error: "Stripe webhook is not configured." });
      return;
    }
    const payload = await rawBody(req).catch(() => null);
    if (!payload) { json(res, 400, { error: "Could not read the webhook body." }); return; }
    const signature = typeof req.headers["stripe-signature"] === "string" ? req.headers["stripe-signature"] : null;
    if (!verifyWebhookSignature(payload.toString("utf8"), signature, env.webhookSecret)) {
      json(res, 400, { error: "Bad signature." });
      return;
    }
    const event = parseStripeEvent(payload.toString("utf8"));
    if (!event) { json(res, 400, { error: "Not a Stripe event." }); return; }
    if (!deps.store.recordEvent(event.id)) { json(res, 200, { received: true, duplicate: true }); return; }
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      // Async payment methods complete the session unpaid first; async_payment_succeeded and
      // invoice.payment_succeeded below are the grants for those, card checkouts pay inside the session.
      deps.store.checkoutCompleted(event.data.object);
    } else if (event.type === "invoice.payment_succeeded") {
      deps.store.invoicePaymentSucceeded(event);
    } else if (event.type === "invoice.payment_failed") {
      deps.store.invoicePaymentFailed(event);
    } else if (event.type === "customer.subscription.deleted") {
      deps.store.subscriptionDeleted(event);
    }
    json(res, 200, { received: true });
  };
}
