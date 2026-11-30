import { createHmac } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { billingProducts, billingProduct, checkoutQuantity, stripePriceEnv } from "./billing.ts";
import { createBillingStore } from "./billing-store.ts";
import { createBillingRoutes, createBillingWebhook } from "./routes/billing.ts";
import { dispatchRoutes } from "./routes/table.ts";
import { json, readBody } from "./harness/http.ts";
import { parseStripeEvent, verifyWebhookSignature, type StripeEnv } from "./stripe.ts";

const folders: string[] = [];
const servers: Server[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise((done) => server.close(done))));
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

function store() {
  const folder = mkdtempSync(join(tmpdir(), "whilo-billing-"));
  folders.push(folder);
  return createBillingStore({ dataDir: folder, products: new Map(billingProducts().map((p) => [p.key, p])) });
}

const env: StripeEnv = { secretKey: "sk_test_x", webhookSecret: "whsec_x" };

describe("billing catalog", () => {
  it("lists unique products and resolves checkout quantities", () => {
    const products = billingProducts();
    expect(new Set(products.map((p) => p.key)).size).toBe(products.length);
    const hours = billingProduct("cloud-hours-nano")!;
    expect(checkoutQuantity(hours, 10)).toBe(10);
    expect(checkoutQuantity(hours, 0)).toBeNull();
    expect(checkoutQuantity(hours, 745)).toBeNull();
    expect(checkoutQuantity(billingProduct("credits-l")!, 5)).toBe(1);
    expect(stripePriceEnv(hours, { STRIPE_PRICE_CLOUD_HOURS_NANO: "price_123" } as NodeJS.ProcessEnv)).toBe("price_123");
    expect(stripePriceEnv(hours, {} as NodeJS.ProcessEnv)).toBeNull();
  });
});

describe("billing store grants", () => {
  const session = (id: string, product: string, extra: Record<string, unknown> = {}) => ({
    id, object: "checkout.session", payment_status: "paid", client_reference_id: "session:buyer@example.com",
    metadata: { whilo_product: product }, ...extra,
  });

  it("grants a plan subscription once, however often the webhook repeats", () => {
    const billing = store();
    billing.checkoutStarted("session:buyer@example.com", "buyer@example.com");
    billing.sessionCreated("cs_1", "session:buyer@example.com", billingProduct("plan-individual-pro-plus-month")!, 1);
    const first = billing.checkoutCompleted(session("cs_1", "plan-individual-pro-plus-month", { subscription: "sub_1", customer: "cus_1" }));
    expect(first).toEqual({ granted: "plan" });
    expect(billing.checkoutCompleted(session("cs_1", "plan-individual-pro-plus-month"))).toBeNull();
    expect(billing.state("session:buyer@example.com").plan?.status).toBe("active");
    expect(billing.state("session:buyer@example.com").purchases).toHaveLength(1);
  });

  it("adds credits, cloud tier and counted hours; unpaid sessions grant nothing", () => {
    const billing = store();
    const key = "local";
    billing.sessionCreated("cs_c", key, billingProduct("credits-l")!, 1);
    expect(billing.checkoutCompleted(session("cs_c", "credits-l", { client_reference_id: key }))).toEqual({ granted: "credits" });
    expect(billing.checkoutCompleted({ ...session("cs_u", "credits-l", { client_reference_id: key }), payment_status: "unpaid" })).toBeNull();
    billing.sessionCreated("cs_u", key, billingProduct("credits-l")!, 1);
    expect(billing.checkoutCompleted({ ...session("cs_u", "credits-l", { client_reference_id: key }), payment_status: "unpaid" })).toBeNull();
    // A pending record's quantity wins; without one the session's whilo_hours metadata counts.
    billing.sessionCreated("cs_h2", key, billingProduct("cloud-hours-nano")!, 1);
    expect(billing.checkoutCompleted(session("cs_h2", "cloud-hours-nano", { client_reference_id: key }))).toEqual({ granted: "cloud-hours" });
    expect(billing.checkoutCompleted(session("cs_x", "cloud-hours-nano", { client_reference_id: key, metadata: { whilo_product: "cloud-hours-nano", whilo_hours: "2" } }))).toEqual({ granted: "cloud-hours" });
    const state = billing.state(key);
    expect(state.credits).toBe(15_000);
    expect(state.cloud.purchasedMinutes).toBe(180);
    expect(billing.cloudCapacity()).toEqual({ tier: null, minutes: 180 });
  });

  it("activates a cloud subscription tier and marks payment failures", () => {
    const billing = store();
    billing.sessionCreated("cs_s", "local", billingProduct("cloud-pro")!, 1);
    billing.checkoutCompleted(session("cs_s", "cloud-pro", { subscription: "sub_c", metadata: { whilo_product: "cloud-pro", whilo_cloud_tier: "pro" } }));
    expect(billing.state("local").cloud).toMatchObject({ tier: "pro", status: "active" });
    expect(billing.cloudCapacity()).toEqual({ tier: "pro", minutes: 0 });
    billing.invoicePaymentFailed({ id: "evt_f", type: "invoice.payment_failed", data: { object: { subscription: "sub_c" } } });
    expect(billing.state("local").cloud.status).toBe("past_due");
    expect(billing.cloudCapacity().tier).toBeNull();
    billing.subscriptionDeleted({ id: "evt_d", type: "customer.subscription.deleted", data: { object: { id: "sub_c" } } });
    expect(billing.state("local").cloud.status).toBe("canceled");
  });
});

async function serve(deps: { env: StripeEnv | null; fetchImpl?: typeof fetch; webhookSecret?: string | null }) {
  const billing = store();
  const routes = [createBillingRoutes({
    store: billing,
    env: () => deps.env,
    publicBase: () => "https://whilo.example.com",
    ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
  })];
  const webhook = createBillingWebhook({ store: billing, env: () => ({ secretKey: "sk_test_x", webhookSecret: deps.webhookSecret === undefined ? "whsec_x" : deps.webhookSecret }), publicBase: () => null });
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (req.method === "POST" && url.pathname === "/api/billing/stripe/webhook") return webhook(req, res);
    const handled = await dispatchRoutes(routes, {
      req, res, url, path: url.pathname, method: req.method ?? "GET",
      auth: { kind: "loopback", scopes: ["admin", "client"] }, json, readBody,
    });
    if (!handled) json(res, 404, { from: "inline routes" });
  });
  servers.push(server);
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  return { base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, billing };
}

describe("/api/billing routes", () => {
  it("lists products and the buyer's empty state", async () => {
    const { base } = await serve({ env });
    const products = await (await fetch(`${base}/api/billing/products`)).json() as { enabled: boolean; products: Array<{ key: string; priceConfigured: boolean }> };
    expect(products.enabled).toBe(true);
    expect(products.products.some((p) => p.key === "plan-individual-max-month")).toBe(true);
    const state = await (await fetch(`${base}/api/billing/state`)).json() as { credits: number; plan: null };
    expect(state.plan).toBeNull();
    expect(state.credits).toBe(0);
  });

  it("creates a Stripe checkout session and returns its URL", async () => {
    const calls: Array<{ url: string; body: string }> = [];
    const fetchImpl = (async (input: unknown, init?: RequestInit) => {
      calls.push({ url: String(input), body: String(init?.body ?? "") });
      return new Response(JSON.stringify({ id: "cs_test_1", url: "https://checkout.stripe.com/pay/cs_test_1" }), { status: 200 });
    }) as typeof fetch;
    const { base, billing } = await serve({ env, fetchImpl });
    const response = await fetch(`${base}/api/billing/checkout`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ product: "credits-m", quantity: 1 }),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ url: "https://checkout.stripe.com/pay/cs_test_1" });
    expect(calls[0]!.url).toBe("https://api.stripe.com/v1/checkout/sessions");
    expect(calls[0]!.body).toContain("line_items%5B0%5D%5Bprice_data%5D%5Bunit_amount%5D=2500");
    // Checkout only opens a pending session; the grant lands when Stripe's webhook completes it.
    expect(billing.state("local").purchases).toEqual([]);
  });

  it("refuses checkout without Stripe configured and unknown products", async () => {
    const off = await serve({ env: null });
    const denied = await fetch(`${off.base}/api/billing/checkout`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    expect(denied.status).toBe(503);
    const { base } = await serve({ env });
    const bad = await fetch(`${base}/api/billing/checkout`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ product: "nope" }) });
    expect(bad.status).toBe(400);
  });

  it("answers the webhook only for a valid signature and grants the session", async () => {
    const { base, billing } = await serve({ env });
    const payload = JSON.stringify({
      id: "evt_1", type: "checkout.session.completed",
      data: { object: { id: "cs_wh", object: "checkout.session", payment_status: "paid", client_reference_id: "local", metadata: { whilo_product: "credits-s" } } },
    });
    const post = (signature: string | null) => fetch(`${base}/api/billing/stripe/webhook`, {
      method: "POST", headers: { "content-type": "application/json", ...(signature ? { "stripe-signature": signature } : {}) }, body: payload,
    });
    expect((await post(null)).status).toBe(400);
    const t = Math.floor(Date.now() / 1000);
    const v1 = createHmac("sha256", "whsec_x").update(`${t}.${payload}`, "utf8").digest("hex");
    expect((await post(`t=${t},v1=${v1}`)).status).toBe(200);
    expect(billing.state("local").credits).toBe(2_500);
    // Same event id again: recorded as a duplicate, no double grant.
    expect((await post(`t=${t},v1=${v1}`)).status).toBe(200);
    expect(billing.state("local").credits).toBe(2_500);
  });

  it("503s the webhook while the webhook secret is unset", async () => {
    const { base } = await serve({ env, webhookSecret: null });
    const response = await fetch(`${base}/api/billing/stripe/webhook`, { method: "POST", body: "{}" });
    expect(response.status).toBe(503);
  });
});

describe("stripe helpers", () => {
  it("verifies webhook signatures within tolerance and rejects tampering", () => {
    const payload = '{"id":"evt"}';
    const t = Math.floor(Date.now() / 1000);
    const good = `t=${t},v1=${createHmac("sha256", "s").update(`${t}.${payload}`).digest("hex")}`;
    expect(verifyWebhookSignature(payload, good, "s")).toBe(true);
    expect(verifyWebhookSignature(payload + " ", good, "s")).toBe(false);
    expect(verifyWebhookSignature(payload, good, "other")).toBe(false);
    expect(verifyWebhookSignature(payload, `t=${t - 400},v1=${createHmac("sha256", "s").update(`${t - 400}.${payload}`).digest("hex")}`, "s")).toBe(false);
    expect(parseStripeEvent("not json")).toBeNull();
    expect(parseStripeEvent('{"id":"e","type":"t","data":{"object":{}}}')?.id).toBe("e");
  });
});
