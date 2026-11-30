import { useEffect, useState } from "react";
import { Coins, Sparkles } from "lucide-react";

import { formatUsd } from "@/lib/monetization";
import { billingCheckoutStarted } from "@/lib/funnel-events";
import { billingProducts, billingState, startCheckout, type BillingProduct, type BillingState } from "@/lib/billing";
import { whiloText } from "@/lib/whilo-workflow-text";

function creditsLabel(product: BillingProduct): string {
  return product.credits ? whiloText("billing.credits.amount", { count: product.credits.toLocaleString() }) : product.label;
}

/** What one thousand credits cost on this pack, so the scale discount is visible without arithmetic. */
function perThousandCredits(product: BillingProduct): number | null {
  if (!product.credits) return null;
  return Math.round(((product.unitAmount / 100) / (product.credits / 1000)) * 100) / 100;
}

/** The Credits tab of the plans page: the buyer's granted balance and the credit packs Stripe sells.
 * Renders nothing purchasable while the server reports billing disabled, so an unconfigured install
 * shows the same page it always did. */
export function CreditsPanel({ refreshKey = 0 }: { refreshKey?: number }) {
  const [catalog, setCatalog] = useState<BillingProduct[] | null>(null);
  const [state, setState] = useState<BillingState | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void billingProducts().then((answer) => {
      if (!live) return;
      setEnabled(answer.enabled);
      setCatalog(answer.products);
    }).catch(() => { if (live) setCatalog([]); });
    void billingState().then((answer) => { if (live) setState(answer); }).catch(() => {});
    return () => { live = false; };
  }, [refreshKey]);

  const products = catalog?.filter((product) => product.kind === "credits") ?? null;
  const cloudPlans = catalog?.filter((product) => product.kind === "cloud") ?? [];
  const productLabel = (key: string) => catalog?.find((product) => product.key === key)?.label ?? key;
  if (!enabled || !products) return null;
  const topCredits = Math.max(0, ...products.map((product) => product.credits ?? 0));
  const bestKey = topCredits > 0 ? products.find((product) => (product.credits ?? 0) === topCredits)?.key : undefined;

  const buy = async (product: BillingProduct) => {
    setBusy(product.key);
    setError(null);
    try {
      const url = await startCheckout(product.key);
      billingCheckoutStarted(product.key, product.unitAmount);
      window.location.assign(url);
    } catch (cause) {
      setBusy(null);
      setError(cause instanceof Error ? cause.message : whiloText("billing.credits.error"));
    }
  };

  return (
    <div className="flex flex-col gap-6" data-channel="billing-credits">
      <div className="flex flex-col gap-1">
        <span className="w-fit rounded-full border border-accent/30 bg-accent/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">{whiloText("billing.credits.badge")}</span>
        <h2 className="text-xl font-bold tracking-tight text-ink">{whiloText("billing.credits.title")}</h2>
        <p className="text-[13px] text-ink-secondary">{whiloText("billing.credits.subtitle")}</p>
      </div>
      {state && (
        <div className="flex flex-wrap items-center gap-6 rounded-2xl border border-hairline bg-card p-4">
          <div className="flex items-center gap-3">
            <Coins size={20} aria-hidden="true" className="text-accent" />
            <div className="flex flex-col">
              <span className="text-[11px] uppercase tracking-wide text-ink-secondary">{whiloText("billing.credits.balance")}</span>
              <span className="text-lg font-bold tabular-nums text-ink">{state.credits.toLocaleString()}</span>
            </div>
          </div>
          {state.plan && (
            <div className="flex items-center gap-3">
              <Sparkles size={20} aria-hidden="true" className="text-accent" />
              <div className="flex flex-col">
                <span className="text-[11px] uppercase tracking-wide text-ink-secondary">{whiloText("billing.credits.plan")}</span>
                <span className="text-[13px] font-semibold text-ink">{productLabel(state.plan.productKey)} · {state.plan.status}</span>
              </div>
            </div>
          )}
          {state.cloud.status === "active" && state.cloud.tier && (
            <div className="flex flex-col">
              <span className="text-[11px] uppercase tracking-wide text-ink-secondary">{whiloText("billing.credits.cloud")}</span>
              <span className="text-[13px] font-semibold text-ink">{state.cloud.tier}</span>
            </div>
          )}
        </div>
      )}
      {error && <p className="text-[13px] text-red-500">{error}</p>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {products.map((product) => {
          const rate = perThousandCredits(product);
          return (
            <article key={product.key} className="flex flex-col gap-4 rounded-3xl border border-hairline bg-card p-5">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-[15px] font-bold text-ink">{creditsLabel(product)}</h3>
                  {product.key === bestKey && (
                    <span className="rounded-full border border-accent/40 bg-accent/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
                      {whiloText("rentals.badge.bestValue")}
                    </span>
                  )}
                </div>
                <p className="text-[12px] text-ink-secondary">{whiloText("billing.credits.packNote")}</p>
              </div>
              <div className="flex items-end justify-between border-t border-hairline pt-4">
                <div className="flex flex-col">
                  <span className="text-2xl font-extrabold tracking-tight text-ink">{formatUsd(product.unitAmount / 100)}</span>
                  {rate !== null && (
                    <span className="text-[11px] text-ink-tertiary">{whiloText("billing.credits.perThousand", { price: formatUsd(rate) })}</span>
                  )}
                </div>
                <span className="text-[11px] text-ink-secondary">{whiloText("billing.credits.oneTime")}</span>
              </div>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void buy(product)}
                className="flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-raised text-[13px] font-semibold text-ink transition-colors hover:bg-accent/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:cursor-wait disabled:opacity-60"
              >
                <Coins size={15} aria-hidden="true" />
                {busy === product.key ? whiloText("billing.credits.opening") : whiloText("billing.credits.buy")}
              </button>
            </article>
          );
        })}
      </div>
      {cloudPlans.length > 0 && (
        <section className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h3 className="text-[15px] font-bold text-ink">{whiloText("billing.cloud.title")}</h3>
            <p className="text-[13px] text-ink-secondary">{whiloText("billing.cloud.subtitle")}</p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {cloudPlans.map((product) => (
              <article key={product.key} className="flex flex-col gap-4 rounded-3xl border border-hairline bg-card p-5">
                <h4 className="text-[14px] font-bold text-ink">{product.label}</h4>
                <div className="flex items-end justify-between border-t border-hairline pt-4">
                  <span className="text-2xl font-extrabold tracking-tight text-ink">{formatUsd(product.unitAmount / 100)}</span>
                  <span className="text-[11px] text-ink-secondary">{whiloText("billing.cloud.perMonth")}</span>
                </div>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void buy(product)}
                  className="flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-raised text-[13px] font-semibold text-ink transition-colors hover:bg-accent/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:cursor-wait disabled:opacity-60"
                >
                  <Sparkles size={15} aria-hidden="true" />
                  {busy === product.key ? whiloText("billing.credits.opening") : whiloText("billing.cloud.subscribe")}
                </button>
              </article>
            ))}
          </div>
        </section>
      )}
      <p className="text-[12px] text-ink-secondary">{whiloText("billing.credits.note")}</p>
    </div>
  );
}
