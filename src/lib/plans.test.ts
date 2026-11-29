import { describe, expect, it } from "vitest";

import { DOMYNIK_MODELS, RENTAL_TIERS, annualMonthly, estimateApiCost, formatContext, formatUsd, monthlyFromHours } from "@/lib/monetization";
import { PERSONAL_PLANS, PLAN_IDS, PLANS, TEAM_PLANS, isNamedPlanValue, plan, planCtaHref, planForTier, planTier, planValueKey, planWithCreditTier, promoMonthlyPrice } from "@/lib/plans";

describe("plans", () => {
  it("has a unique id per plan, covering the Individual / Teams / Enterprise ladder", () => {
    const ids = PLANS.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual([...PLAN_IDS]);
    expect(ids).toEqual(["individual", "teams", "enterprise"]);
  });

  it("splits personal from enterprise without losing the team and sales tiers", () => {
    expect(PERSONAL_PLANS.map((entry) => entry.id)).toEqual(["individual"]);
    expect(TEAM_PLANS.map((entry) => entry.id)).toEqual(["teams", "enterprise"]);
    expect(PERSONAL_PLANS.length + TEAM_PLANS.length).toBe(PLANS.length);
  });

  it("keeps every paid tier priced above zero and annual below monthly", () => {
    for (const entry of PLANS) {
      if (entry.priceMonthly === null) continue;
      expect(entry.priceMonthly).toBeGreaterThan(0);
      expect(entry.priceAnnualMonthly).toBeLessThan(entry.priceMonthly);
    }
    for (const entry of PLANS.flatMap((candidate) => candidate.creditTiers ?? [])) {
      expect(entry.priceMonthly).toBeGreaterThan(0);
      expect(entry.priceAnnualMonthly).toBeLessThan(entry.priceMonthly);
    }
  });

  it("highlights exactly one plan per audience", () => {
    expect(PERSONAL_PLANS.filter((entry) => entry.highlight)).toHaveLength(1);
    expect(TEAM_PLANS.filter((entry) => entry.highlight)).toHaveLength(0);
  });

  it("maps marketing plan ids to the server's stored tier names", () => {
    expect(planTier("individual")).toBe("pro");
    expect(planTier("teams")).toBe("team");
    expect(planTier("enterprise")).toBe("enterprise");
    expect(planForTier("pro")?.id).toBe("individual");
    expect(planForTier("team")?.id).toBe("teams");
    expect(planForTier(undefined)).toBeUndefined();
    expect(planForTier("nope")).toBeUndefined();
  });

  it("throws on an unknown plan id", () => {
    // @ts-expect-error deliberately outside the union
    expect(() => plan("free")).toThrow();
  });

  it("treats only unlimited and custom as named values", () => {
    expect(isNamedPlanValue("unlimited")).toBe(true);
    expect(isNamedPlanValue("custom")).toBe(true);
    expect(isNamedPlanValue("500")).toBe(false);
    expect(planValueKey("unlimited")).toBe("plans.value.unlimited");
  });

  it("lets Individual pick Premium, Pro+, Max or Ultra, with price, credits and specs following the choice", () => {
    const individual = plan("individual");
    expect(individual.creditTiers?.map((tier) => tier.id)).toEqual(["premium", "pro-plus", "max", "ultra"]);
    const premium = planWithCreditTier(individual, "premium");
    const proPlus = planWithCreditTier(individual, "pro-plus");
    const max = planWithCreditTier(individual, "max");
    const ultra = planWithCreditTier(individual, "ultra");
    expect([premium.priceMonthly, proPlus.priceMonthly, max.priceMonthly, ultra.priceMonthly]).toEqual([10, 39, 99, 249]);
    expect([premium.priceAnnualMonthly, proPlus.priceAnnualMonthly, max.priceAnnualMonthly, ultra.priceAnnualMonthly]).toEqual([8, 31, 79, 199]);
    const credits = (entry: typeof individual) => entry.limitKeys.find((limit) => limit.key === "plans.limit.credits")?.value;
    expect([credits(premium), credits(proPlus), credits(max), credits(ultra)]).toEqual(["2,000", "10,000", "20,000", "40,000"]);
    expect([premium.tokenValueUsd, proPlus.tokenValueUsd, max.tokenValueUsd, ultra.tokenValueUsd]).toEqual([25, 110, 220, 600]);
    // Each tier carries its own limits, benefits and spec block.
    expect(premium.limitKeys.find((limit) => limit.key === "plans.limit.agents")?.value).toBe("5");
    expect(ultra.limitKeys.find((limit) => limit.key === "plans.limit.agents")?.value).toBe("100");
    expect(premium.specs?.[0]?.value).toBe("1");
    expect(ultra.specs?.[0]?.value).toBe("10");
    expect(ultra.benefitKeys.some((benefit) => benefit.key === "plans.benefit.priority")).toBe(true);
    expect(premium.benefitKeys.some((benefit) => benefit.key === "plans.benefit.priority")).toBe(false);
  });

  it("lets Teams pick Pro+ or Ultra with seats, credits and specs following the choice", () => {
    const teams = plan("teams");
    expect(teams.creditTiers?.map((tier) => tier.id)).toEqual(["team-pro", "team-ultra"]);
    const pro = planWithCreditTier(teams, "team-pro");
    const ultra = planWithCreditTier(teams, "team-ultra");
    expect([pro.priceMonthly, ultra.priceMonthly]).toEqual([149, 499]);
    expect([pro.priceAnnualMonthly, ultra.priceAnnualMonthly]).toEqual([119, 399]);
    const seats = (entry: typeof teams) => entry.limitKeys.find((limit) => limit.key === "plans.limit.seats")?.value;
    expect([seats(pro), seats(ultra)]).toEqual(["10", "25"]);
    expect(pro.specs?.length).toBeGreaterThan(0);
  });

  it("returns the plan untouched when no credit tier matches", () => {
    expect(planWithCreditTier(plan("individual"), "whatever")).toEqual(plan("individual"));
    expect(planWithCreditTier(plan("individual"), null).priceMonthly).toBe(39);
  });

  it("sends checkout plans to signup and the Enterprise card to sales", () => {
    expect(planCtaHref(plan("individual"))).toBe("/app?signup=1&plan=individual");
    expect(planCtaHref(plan("teams"))).toBe("/app?signup=1&plan=teams");
    expect(planCtaHref(plan("enterprise"))).toMatch(/^mailto:sales@onerall\.com\?subject=/);
  });

  it("applies the Black Friday promo to Individual monthly tiers only", () => {
    const individual = plan("individual");
    expect(promoMonthlyPrice(planWithCreditTier(individual, "pro-plus"))).toBe(19.5);
    expect(promoMonthlyPrice(planWithCreditTier(individual, "premium"))).toBe(5);
    expect(promoMonthlyPrice(planWithCreditTier(individual, "pro-plus"), new Date("2026-12-01T00:00:00-03:00"))).toBeNull();
    expect(promoMonthlyPrice(plan("teams"))).toBeNull();
    expect(promoMonthlyPrice(plan("enterprise"))).toBeNull();
  });
});

describe("monetization", () => {
  it("prices rental tiers in ascending monthly order", () => {
    const monthly = RENTAL_TIERS.map((tier) => tier.monthly);
    expect(monthly).toEqual([...monthly].sort((a, b) => a - b));
    expect(RENTAL_TIERS.filter((tier) => tier.highlight)).toHaveLength(1);
  });

  it("bills hourly usage and caps the monthly equivalent", () => {
    const tier = RENTAL_TIERS[1];
    expect(monthlyFromHours(1, tier)).toBe(Math.round(tier.hourly * 100) / 100);
    expect(monthlyFromHours(720, tier)).toBe(Math.round(720 * tier.hourly * 100) / 100);
  });

  it("computes twenty percent off for annual", () => {
    expect(annualMonthly(100)).toBe(80);
  });

  it("formats zero, whole and fractional dollars", () => {
    expect(formatUsd(0)).toBe("$0");
    expect(formatUsd(29)).toBe("$29");
    expect(formatUsd(0.28)).toBe("$0.28");
  });

  it("estimates API cost from the model's per-million rates", () => {
    const model = DOMYNIK_MODELS[0];
    expect(estimateApiCost(model, 1_000_000, 1_000_000)).toBe(Math.round((model.inputPerMillion + model.outputPerMillion) * 100) / 100);
    expect(estimateApiCost(model, 0, 0)).toBe(0);
  });

  it("reads context windows as people say them", () => {
    expect(formatContext(1_000_000)).toBe("1M");
    expect(formatContext(2_000_000)).toBe("2M");
    expect(formatContext(1_500_000)).toBe("1.5M");
    expect(formatContext(200_000)).toBe("200K");
  });
});
