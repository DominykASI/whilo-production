import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";

import { cn } from "@/lib/cn";
import { planCtaClicked } from "@/lib/funnel-events";
import { activeLocale } from "@/lib/i18n";
import { formatUsd } from "@/lib/monetization";
import {
  BLACK_FRIDAY_PROMO,
  isNamedPlanValue,
  planCtaHref,
  planValueKey,
  planWithCreditTier,
  promoMonthlyPrice,
  type Plan,
} from "@/lib/plans";
import { whiloText } from "@/lib/whilo-workflow-text";

export type Billing = "monthly" | "annual";
export type PlanCardSkin = "app" | "site";

const SKIN = {
  app: {
    card: "rounded-3xl p-6 gap-5 transition-all duration-300",
    cardHighlight: "border-accent/60 bg-gradient-to-b from-accent/[0.12] via-card to-card shadow-[0_0_50px_-12px] shadow-accent/40",
    cardPlain: "border-hairline bg-card hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-2xl hover:shadow-black/30 group",
    badge: "border-accent/40 bg-accent/15 text-accent",
    select: "border-hairline bg-inset focus:border-focus",
    price: "text-4xl",
    rule: "border-hairline",
    limitValue: "font-semibold text-ink",
    ctaHighlight: "bg-accent text-white shadow-lg shadow-accent/30 hover:brightness-110",
    ctaPlain: "border border-hairline bg-raised text-ink hover:border-accent/50 hover:bg-accent/10",
  },
  site: {
    card: "rounded-3xl p-7 gap-6 transition-all duration-300",
    cardHighlight: "border-accent/60 bg-gradient-to-b from-accent/[0.14] via-white/[0.02] to-transparent shadow-[0_0_60px_-14px] shadow-accent/50 lg:-translate-y-2",
    cardPlain: "border-white/10 bg-white/[0.02] hover:border-accent/40 hover:bg-white/[0.04]",
    badge: "border-accent/40 bg-accent/15 text-accent",
    select: "border-white/10 bg-black/40 focus:border-accent/60",
    price: "text-5xl",
    rule: "border-white/10",
    limitValue: "font-semibold tabular-nums text-ink",
    ctaHighlight: "bg-accent text-white shadow-lg shadow-accent/30 hover:brightness-110",
    ctaPlain: "border border-white/15 bg-white/[0.03] text-ink hover:border-accent/50 hover:bg-accent/10",
  },
} as const;

interface PlanCardProps {
  plan: Plan;
  billing: Billing;
  skin?: PlanCardSkin;
  /** The app's plan page reacts in place; the public page navigates, so it renders a link with this href.
   * `tierId` is the credit tier picked inside the card, for buyers that price per tier. */
  onChoose?: (id: string, tierId: string | null) => void;
}

/**
 * One plan, in both places it is sold: the app's plans page and the public pricing site. The credit
 * selector, the price with its annual and promo forms, the limits and the benefits live here once, so
 * a price or a benefit copy changes in a single place.
 */
export function PlanCard({ plan, billing, skin = "app", onChoose }: PlanCardProps) {
  const s = SKIN[skin];
  const [creditTier, setCreditTier] = useState<string | null>(
    plan.creditTiers?.find((tier) => tier.popular)?.id ?? plan.creditTiers?.[0]?.id ?? null,
  );
  const shown = planWithCreditTier(plan, creditTier);
  const monthly = billing === "annual" ? shown.priceAnnualMonthly : shown.priceMonthly;
  const promo = billing === "monthly" ? promoMonthlyPrice(shown) : null;
  const promoDate = new Intl.DateTimeFormat(activeLocale(), { day: "numeric", month: "short", timeZone: "America/Sao_Paulo" }).format(new Date(BLACK_FRIDAY_PROMO.endsAt));
  const label = `${whiloText(plan.ctaKey)} — ${whiloText(plan.nameKey)}`;
  // One click, one intent, measured the same whether it navigates or reacts in place.
  const choose = (id: string) => { planCtaClicked(id, billing); onChoose?.(id, creditTier); };
  const ctaClass = cn(
    "flex items-center justify-center gap-2 rounded-xl text-[14px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60",
    skin === "app" ? "h-11" : "h-12",
    plan.highlight ? s.ctaHighlight : s.ctaPlain,
  );

  return (
    <article
      data-plan={plan.id}
      data-plan-audience={plan.audience}
      data-plan-highlight={plan.highlight ? "true" : "false"}
      className={cn("relative flex flex-col border", s.card, plan.highlight ? s.cardHighlight : s.cardPlain)}
    >
      {plan.highlight && (
        <span aria-hidden className="pointer-events-none absolute inset-x-0 -top-px h-px bg-gradient-to-r from-transparent via-accent to-transparent" />
      )}
      <header className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-lg font-bold tracking-tight text-ink">{whiloText(plan.nameKey)}</h3>
          {shown.badgeKey && (
            <span className={cn("rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider", s.badge)}>
              {whiloText(shown.badgeKey)}
            </span>
          )}
        </div>
        <p className="text-[13px] leading-5 text-ink-secondary">{whiloText(plan.taglineKey)}</p>
      </header>

      {plan.creditTiers && (
        <label className="flex flex-col gap-1.5 text-[12px] text-ink-secondary">
          {whiloText("plans.credit.label")}
          <select
            value={creditTier ?? ""}
            onChange={(event) => setCreditTier(event.target.value)}
            aria-label={whiloText("plans.credit.label")}
            className={cn("h-11 cursor-pointer rounded-xl border px-3 text-[13px] font-medium text-ink focus:outline-none", s.select)}
          >
            {plan.creditTiers.map((tier) => (
              <option key={tier.id} value={tier.id}>
                {whiloText(tier.nameKey)} · {tier.credits} credits
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="flex flex-col gap-1">
        {promo !== null && shown.priceMonthly !== null ? (
          <>
            <span className="inline-flex w-fit items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-500">
              {whiloText("co.plans.promo.badge", { percent: BLACK_FRIDAY_PROMO.discountPercent, date: promoDate })}
            </span>
            <div className="flex items-end gap-2">
              <span className={cn("font-extrabold tracking-tight text-ink", s.price)}>{formatUsd(promo)}</span>
              <span className="pb-1.5 text-[12px] text-ink-secondary">{whiloText("plans.perMonth")}</span>
              <span className="pb-1.5 text-base font-medium text-ink-tertiary line-through">{formatUsd(shown.priceMonthly)}</span>
            </div>
            <p className="text-[11px] text-emerald-500">
              {whiloText("co.plans.promo.line", { from: formatUsd(shown.priceMonthly), to: formatUsd(promo), date: promoDate })}
            </p>
          </>
        ) : (
          <div className="flex items-end gap-1.5">
            <span className={cn("font-extrabold tracking-tight text-ink", s.price)}>{priceLabel(shown, billing)}</span>
            {monthly !== null && monthly > 0 && (
              <span className="pb-1.5 text-[12px] text-ink-secondary">
                {whiloText("plans.perMonth")}
                {billing === "annual" && <span className="ml-1 text-accent">{whiloText("plans.billedAnnual")}</span>}
              </span>
            )}
          </div>
        )}
        {promo === null && billing === "annual" && monthly !== null && monthly > 0 && shown.priceMonthly !== null && (
          <p className="text-[11px] text-accent">{whiloText("co.plans.annualSave", { price: formatUsd(shown.priceMonthly) })}</p>
        )}
        {shown.tokenValueUsd != null && shown.tokenValueUsd > 0 && (
          <p className="text-[11px] font-medium text-ink-secondary">
            {whiloText("plans.credit.tokenValue", { value: formatUsd(shown.tokenValueUsd) })}
          </p>
        )}
      </div>

      <ul className={cn("flex flex-col gap-2.5 border-t pt-5", s.rule)} aria-label={`${whiloText(plan.nameKey)} limits`}>
        {shown.limitKeys.map((limit) => (
          <li key={limit.key} className="flex items-center justify-between gap-3 text-[13px]">
            <span className="text-ink-secondary">{whiloText(limit.key)}</span>
            <span className={s.limitValue}>{isNamedPlanValue(limit.value) ? whiloText(planValueKey(limit.value)) : limit.value}</span>
          </li>
        ))}
      </ul>

      <ul className="flex flex-1 flex-col gap-2" aria-label={`${whiloText(plan.nameKey)} benefits`}>
        {shown.benefitKeys.map((benefit) => (
          <li key={benefit.key} className="flex items-start gap-2 text-[13px] text-ink-secondary">
            <Check size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
            <span>{whiloText(benefit.key)}</span>
          </li>
        ))}
      </ul>

      {shown.specs && shown.specs.length > 0 && (
        <dl className={cn("grid grid-cols-3 gap-2 border-t pt-4", s.rule)} aria-label={`${whiloText(plan.nameKey)} specs`}>
          {shown.specs.map((row) => (
            <div key={row.labelKey} className="flex flex-col gap-0.5">
              <dt className="text-[10px] font-medium uppercase tracking-wide text-ink-tertiary">{whiloText(row.labelKey)}</dt>
              <dd className="text-[12px] font-semibold tabular-nums text-ink-secondary">
                {row.valueKey ? whiloText(row.valueKey) : row.value}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {plan.cta === "sales" || !onChoose ? (
        <a href={planCtaHref(plan)} onClick={() => planCtaClicked(plan.id, billing)} aria-label={label} className={ctaClass}>
          {whiloText(plan.ctaKey)}
          <ArrowRight size={16} aria-hidden="true" />
        </a>
      ) : (
        <button type="button" onClick={() => choose(plan.id)} aria-label={label} className={ctaClass}>
          {whiloText(plan.ctaKey)}
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      )}
    </article>
  );
}

/** The plan's price in its billing period: "Custom" for a plan sold by conversation, "Free" for a zero price. */
export function priceLabel(plan: Plan, billing: Billing): string {
  const monthly = billing === "annual" ? plan.priceAnnualMonthly : plan.priceMonthly;
  if (monthly === null) return whiloText("plans.custom");
  if (monthly === 0) return whiloText("plans.free");
  return formatUsd(monthly);
}