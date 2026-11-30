import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import { t } from "@/lib/i18n";
import { billingProducts, billingState, checkoutReturn, clearCheckoutReturn } from "@/lib/billing";
import { billingCheckoutCancelled, billingPurchaseCompleted } from "@/lib/funnel-events";
import { NoticeCard, NoticeToast } from "./NoticeCard";

const POLL_MS = 1_500;
const POLL_DEADLINE_MS = 15_000;

type Phase = "pending" | "credited" | "cancel";

/** What Stripe Checkout returns with (`?checkout=success|cancel&session_id=…`), handled once for the
 * whole app: a notice on every surface, and on success a poll of /api/billing/state until the webhook
 * grant lands, then the credited balance. The return params are captured during the first render —
 * before any effect can clear them — and removed right after. */
export function CheckoutReturn() {
  const [returned] = useState(() => checkoutReturn());
  const [phase, setPhase] = useState<Phase | null>(null);
  const [hidden, setHidden] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);

  useEffect(() => {
    if (!returned) return;
    clearCheckoutReturn();
    if (returned.status === "cancel") {
      billingCheckoutCancelled();
      setPhase("cancel");
      return;
    }
    const sessionId = returned.sessionId;
    setPhase("pending");
    let live = true;
    void (async () => {
      const before = await billingState().catch(() => null);
      const deadline = Date.now() + POLL_DEADLINE_MS;
      while (live && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        if (!live) return;
        const state = await billingState().catch(() => null);
        if (!state) continue;
        const purchase = sessionId ? state.purchases.find((entry) => entry.sessionId === sessionId) : undefined;
        const creditsGrew = before !== null && state.credits > before.credits;
        const planMoved = before !== null && JSON.stringify(state.plan) !== JSON.stringify(before.plan);
        const cloudMoved = before !== null && JSON.stringify(state.cloud) !== JSON.stringify(before.cloud);
        if (!purchase && !creditsGrew && !planMoved && !cloudMoved) continue;
        const catalog = await billingProducts().catch(() => null);
        const product = catalog?.products.find((entry) => entry.key === purchase?.productKey) ?? null;
        if (purchase && product) {
          billingPurchaseCompleted(product.key, product.kind, purchase.amount ?? product.unitAmount, product.credits ?? null, product.plan?.id ?? null);
        }
        const grantedCredits = product?.credits ?? (before ? Math.max(0, state.credits - before.credits) : 0);
        const isCredits = product ? product.kind === "credits" : creditsGrew;
        setDetail(isCredits && grantedCredits > 0
          ? `${t("billing.checkout.creditedCredits", { count: grantedCredits.toLocaleString() })} — ${t("billing.credits.balance")}: ${state.credits.toLocaleString()}`
          : product?.label ?? null);
        setPhase("credited");
        return;
      }
    })();
    return () => { live = false; };
  }, [returned]);

  if (!phase || hidden) return null;
  if (phase === "cancel") {
    return <NoticeToast text={t("billing.checkout.cancel")} onDone={() => setHidden(true)} />;
  }
  if (phase === "credited") {
    return <NoticeToast text={detail ?? t("billing.checkout.success")} onDone={() => setHidden(true)} />;
  }
  return (
    <NoticeCard titleId="checkout-return-title" icon={Loader2} title={t("billing.checkout.success")} onDismiss={() => setHidden(true)} />
  );
}
