// What Stripe sales grant on this server, in one JSON file under the data dir. Every grant is keyed so a
// replayed webhook or a retried checkout can never pay twice: events dedupe by Stripe event id, sessions by
// checkout session id, subscriptions by subscription id.
//
// The buyer key comes from the authenticated request (`session:<email|id>` or `local` for the loopback owner)
// and travels to Stripe as `client_reference_id`, so the webhook credits the same buyer the checkout named.
// A `pending` row written when the session is created carries the exact product and quantity, so the grant
// never has to re-derive them from Stripe's payload.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

import { writeFileAtomic } from "./atomic.ts";
import type { BillingKind, BillingProduct } from "./billing.ts";
import type { StripeEvent } from "./stripe.ts";

export const BILLING_FILE = "billing.json";

const MAX_EVENTS = 5_000;
const MAX_SESSIONS = 2_000;
const MAX_PENDING = 2_000;

const buyerSchema = z.object({
  email: z.string().max(320).optional(),
  stripeCustomerId: z.string().max(200).optional(),
  plan: z.object({
    productKey: z.string(),
    status: z.enum(["active", "past_due", "canceled"]),
    interval: z.enum(["month", "year"]).nullable(),
    currentPeriodEnd: z.number().nullable(),
    at: z.number(),
  }).optional(),
  credits: z.number().nonnegative(),
  cloud: z.object({
    tier: z.string().nullable(),
    status: z.enum(["none", "active", "past_due", "canceled"]),
    currentPeriodEnd: z.number().nullable(),
    /** When the active cloud subscription was granted; picks the capacity tier on a shared home. */
    at: z.number().nullable(),
    /** Counted cloud-computer minutes bought by the hour, per quota tier. */
    minutes: z.record(z.string(), z.number().nonnegative()),
  }),
  sessions: z.record(z.string(), z.object({ productKey: z.string(), at: z.number(), status: z.string(), amount: z.number().optional() })),
});

const pendingSchema = z.object({
  buyerKey: z.string(),
  productKey: z.string(),
  kind: z.enum(["plan", "credits", "cloud", "cloud-hours"]),
  quantity: z.number().int().positive(),
  at: z.number(),
  /** Stripe ids seen on the unpaid checkout.session.completed, so a later invoice.payment_succeeded
   * for an async payment method can find this pending grant. */
  subscription: z.string().max(200).optional(),
  paymentIntent: z.string().max(200).optional(),
  invoice: z.string().max(200).optional(),
});

const fileSchema = z.object({
  v: z.literal(1),
  buyers: z.record(z.string(), buyerSchema),
  pending: z.record(z.string(), pendingSchema).default({}),
  subscriptions: z.record(z.string(), z.string()).default({}),
  events: z.record(z.string(), z.number()).default({}),
});

type Buyer = z.infer<typeof buyerSchema>;
type Pending = z.infer<typeof pendingSchema>;
type File = z.infer<typeof fileSchema>;

export interface BillingBuyerState {
  plan: { productKey: string; status: string; interval: "month" | "year" | null; currentPeriodEnd: number | null } | null;
  credits: number;
  cloud: { tier: string | null; status: string; currentPeriodEnd: number | null; purchasedMinutes: number };
  purchases: { sessionId: string; productKey: string; at: number; status: string; amount: number | null }[];
}

export interface BillingStore {
  /** Public read for GET /api/billing/state. */
  state(buyerKey: string): BillingBuyerState;
  /** Marks the buyer row a checkout is about to name; returns nothing. */
  checkoutStarted(buyerKey: string, email?: string | null): void;
  /** Remembers what a just-created Stripe session sells, keyed by its id, for the webhook grant. */
  sessionCreated(sessionId: string, buyerKey: string, product: BillingProduct, quantity: number): void;
  /** True the first time an event id is seen; false on replay. */
  recordEvent(eventId: string): boolean;
  /** Grants a completed checkout session. Idempotent by session id. Returns what it granted, or null on replay. */
  checkoutCompleted(session: Record<string, unknown>): { granted: string } | null;
  /** invoice.payment_failed: marks the buyer's subscription past_due. */
  invoicePaymentFailed(event: StripeEvent): void;
  /** invoice.payment_succeeded: grants a pending checkout whose async payment just cleared. Idempotent
   * by session id, same as checkoutCompleted; renewal invoices match no pending row and grant nothing. */
  invoicePaymentSucceeded(event: StripeEvent): { granted: string } | null;
  /** customer.subscription.deleted: marks the matching plan/cloud canceled. */
  subscriptionDeleted(event: StripeEvent): void;
  /** Aggregate cloud-computer capacity across buyers, for the cloud-quota gate on a shared home. */
  cloudCapacity(): { tier: string | null; minutes: number };
}

const emptyBuyer = (): Buyer => ({ credits: 0, cloud: { tier: null, status: "none", currentPeriodEnd: null, at: null, minutes: {} }, sessions: {} });

function str(object: Record<string, unknown>, key: string): string | null {
  const value = object[key];
  return typeof value === "string" && value ? value : null;
}

function metadataOf(object: Record<string, unknown>): Record<string, string> {
  const metadata = object.metadata;
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(metadata as Record<string, unknown>)) {
    if (typeof value === "string") out[key] = value;
  }
  return out;
}

export function createBillingStore(deps: { dataDir: string; now?: () => number; products?: Map<string, BillingProduct> }): BillingStore {
  const now = deps.now ?? Date.now;
  const file = join(deps.dataDir, BILLING_FILE);
  let data: File = { v: 1, buyers: {}, pending: {}, subscriptions: {}, events: {} };
  try {
    const parsed = fileSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
    if (parsed.success) data = parsed.data;
  } catch {
    // none yet, or unreadable: sales start empty
  }

  const persist = () => {
    const eventIds = Object.keys(data.events);
    if (eventIds.length > MAX_EVENTS) {
      const oldest = eventIds.sort((a, b) => (data.events[a] ?? 0) - (data.events[b] ?? 0)).slice(0, eventIds.length - MAX_EVENTS);
      for (const id of oldest) delete data.events[id];
    }
    for (const record of Object.values(data.buyers)) {
      const sessions = Object.entries(record.sessions);
      if (sessions.length > MAX_SESSIONS) {
        const drop = sessions.sort((a, b) => a[1].at - b[1].at).slice(0, sessions.length - MAX_SESSIONS).map(([id]) => id);
        for (const id of drop) delete record.sessions[id];
      }
    }
    const pendingIds = Object.keys(data.pending);
    if (pendingIds.length > MAX_PENDING) {
      const oldest = pendingIds.sort((a, b) => (data.pending[a]?.at ?? 0) - (data.pending[b]?.at ?? 0)).slice(0, pendingIds.length - MAX_PENDING);
      for (const id of oldest) delete data.pending[id];
    }
    try {
      writeFileAtomic(file, `${JSON.stringify(data)}\n`, { mode: 0o600 });
    } catch (error) {
      console.warn(`billing: could not save ${file}: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  const buyer = (key: string): Buyer => (data.buyers[key] ??= emptyBuyer());
  const productOf = (key: string | null): BillingProduct | null => {
    if (deps.products && key) return deps.products.get(key) ?? null;
    return null;
  };

  const grant = (pending: Pending | null, session: Record<string, unknown>, kind: BillingKind, productKey: string): string => {
    const buyerKey = pending?.buyerKey ?? str(session, "client_reference_id");
    if (!buyerKey) return "unmatched";
    const record = buyer(buyerKey);
    const at = now();
    const sessionId = str(session, "id") ?? "";
    if (sessionId && record.sessions[sessionId]) return "replay";
    const customer = str(session, "customer");
    const subscription = str(session, "subscription");
    if (customer && !record.stripeCustomerId) record.stripeCustomerId = customer;
    if (subscription) data.subscriptions[subscription] = buyerKey;
    const product = productOf(productKey);
    const quantity = pending?.quantity ?? (kind === "cloud-hours" ? (Number(metadataOf(session).whilo_hours) || 1) : 1);
    const amount = product ? product.unitAmount * (kind === "cloud-hours" ? quantity : 1) : undefined;
    if (sessionId) record.sessions[sessionId] = { productKey, at, status: "granted", ...(amount !== undefined ? { amount } : {}) };

    if (kind === "plan") {
      record.plan = { productKey, status: "active", interval: product?.interval ?? null, currentPeriodEnd: null, at };
      return "plan";
    }
    if (kind === "credits") {
      if (!product?.credits) return "unknown";
      record.credits += product.credits;
      return "credits";
    }
    if (kind === "cloud") {
      const tier = product?.cloudTier ?? metadataOf(session).whilo_cloud_tier ?? null;
      if (!tier) return "unknown";
      record.cloud.tier = tier;
      record.cloud.status = "active";
      record.cloud.currentPeriodEnd = null;
      record.cloud.at = at;
      return "cloud";
    }
    if (kind === "cloud-hours") {
      const tier = product?.cloudTier ?? metadataOf(session).whilo_cloud_tier;
      if (!tier) return "unknown";
      record.cloud.minutes[tier] = (record.cloud.minutes[tier] ?? 0) + quantity * 60;
      return "cloud-hours";
    }
    return "unknown";
  };

  return {
    state(buyerKey) {
      const record = data.buyers[buyerKey];
      if (!record) {
        return { plan: null, credits: 0, cloud: { tier: null, status: "none", currentPeriodEnd: null, purchasedMinutes: 0 }, purchases: [] };
      }
      const purchasedMinutes = Object.values(record.cloud.minutes).reduce((sum, minutes) => sum + minutes, 0);
      return {
        plan: record.plan ? { productKey: record.plan.productKey, status: record.plan.status, interval: record.plan.interval, currentPeriodEnd: record.plan.currentPeriodEnd } : null,
        credits: record.credits,
        cloud: { tier: record.cloud.tier, status: record.cloud.status, currentPeriodEnd: record.cloud.currentPeriodEnd, purchasedMinutes },
        purchases: Object.entries(record.sessions)
          .map(([sessionId, entry]) => ({ sessionId, productKey: entry.productKey, at: entry.at, status: entry.status, amount: entry.amount ?? null }))
          .sort((a, b) => b.at - a.at),
      };
    },
    checkoutStarted(buyerKey, email) {
      const record = buyer(buyerKey);
      if (email && !record.email) record.email = email.slice(0, 320);
      persist();
    },
    sessionCreated(sessionId, buyerKey, product, quantity) {
      data.pending[sessionId] = { buyerKey, productKey: product.key, kind: product.kind, quantity, at: now() };
      persist();
    },
    recordEvent(eventId) {
      if (data.events[eventId] !== undefined) return false;
      data.events[eventId] = now();
      persist();
      return true;
    },
    checkoutCompleted(session) {
      const sessionId = str(session, "id") ?? "";
      const pending = sessionId ? data.pending[sessionId] ?? null : null;
      const metadata = metadataOf(session);
      const productKey = pending?.productKey ?? metadata.whilo_product ?? null;
      // Without our pending record the catalog still names the kind, so a webhook that arrives before
      // sessionCreated (or after a restart lost it) can still grant.
      const kind = (pending?.kind ?? productOf(productKey)?.kind ?? null) as BillingKind | null;
      if (!productKey || !kind) { persist(); return null; }
      // A session Stripe reports unpaid (async payment methods) grants nothing yet; the pending record
      // stays so the later paid completion still resolves quantity and kind, and keeps the Stripe ids
      // an invoice.payment_succeeded can be matched back to this session by.
      const paymentStatus = str(session, "payment_status");
      if (paymentStatus && paymentStatus !== "paid" && paymentStatus !== "no_payment_required") {
        if (pending && sessionId) {
          const subscription = str(session, "subscription");
          const paymentIntent = str(session, "payment_intent");
          const invoice = str(session, "invoice");
          if (subscription && !pending.subscription) pending.subscription = subscription;
          if (paymentIntent && !pending.paymentIntent) pending.paymentIntent = paymentIntent;
          if (invoice && !pending.invoice) pending.invoice = invoice;
        }
        persist();
        return null;
      }
      if (pending && sessionId) delete data.pending[sessionId];
      const granted = grant(pending, session, kind, productKey);
      persist();
      return granted === "replay" || granted === "unmatched" || granted === "unknown" ? null : { granted };
    },
    invoicePaymentSucceeded(event) {
      const invoice = event.data.object;
      const subscription = str(invoice, "subscription");
      const paymentIntent = str(invoice, "payment_intent");
      const invoiceId = str(invoice, "id");
      const match = Object.entries(data.pending).find(([, pending]) =>
        (subscription !== null && pending.subscription === subscription) ||
        (paymentIntent !== null && pending.paymentIntent === paymentIntent) ||
        (invoiceId !== null && pending.invoice === invoiceId));
      if (!match) return null;
      const [sessionId, pending] = match;
      delete data.pending[sessionId];
      const session: Record<string, unknown> = {
        id: sessionId,
        client_reference_id: pending.buyerKey,
        customer: str(invoice, "customer"),
        subscription,
        payment_status: "paid",
        metadata: { whilo_product: pending.productKey },
      };
      const granted = grant(pending, session, pending.kind, pending.productKey);
      persist();
      return granted === "replay" || granted === "unmatched" || granted === "unknown" ? null : { granted };
    },
    invoicePaymentFailed(event) {
      const invoice = event.data.object;
      const subscription = str(invoice, "subscription");
      const buyerKey = subscription ? data.subscriptions[subscription] : null;
      if (!buyerKey) return;
      const record = data.buyers[buyerKey];
      if (!record) return;
      if (record.plan?.status === "active") record.plan = { ...record.plan, status: "past_due" };
      if (record.cloud.status === "active") record.cloud = { ...record.cloud, status: "past_due" };
      persist();
    },
    subscriptionDeleted(event) {
      const subscription = event.data.object;
      const id = str(subscription, "id");
      const buyerKey = id ? data.subscriptions[id] : null;
      if (!buyerKey) return;
      const record = data.buyers[buyerKey];
      if (!record) return;
      if (record.plan) record.plan = { ...record.plan, status: "canceled" };
      if (record.cloud.tier) record.cloud = { ...record.cloud, status: "canceled" };
      persist();
    },
    cloudCapacity() {
      let tier: string | null = null;
      let tierAt = -1;
      let minutes = 0;
      for (const record of Object.values(data.buyers)) {
        for (const bought of Object.values(record.cloud.minutes)) minutes += bought;
        if (record.cloud.status === "active" && record.cloud.tier && (record.cloud.at ?? 0) >= tierAt) {
          tier = record.cloud.tier;
          tierAt = record.cloud.at ?? 0;
        }
      }
      return { tier, minutes };
    },
  };
}
