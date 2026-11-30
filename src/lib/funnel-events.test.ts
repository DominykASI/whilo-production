import { beforeEach, describe, expect, it, vi } from "vitest";

const captured: Array<{ event: string; props?: Record<string, unknown> }> = [];

vi.mock("@/lib/analytics", () => ({
  track: (event: string, props?: Record<string, unknown>) => { captured.push({ event, props }); },
}));

const {
  planCancelled, planCtaClicked, planDowngraded, planKept, pricingViewed, seatsAdded,
  trialTransition, upgradeCardDismissed, upgradeCardShown, upgradeConfirmed, upgradePreviewed,
} = await import("./funnel-events");

beforeEach(() => { captured.length = 0; });

describe("the upgrade card", () => {
  it("reports the tier, band and source that made it appear", () => {
    upgradeCardShown("pro", "over", "app_usage");
    expect(captured).toEqual([{ event: "upgrade_card_shown", props: { tier: "pro", band: "over", source: "app_usage" } }]);
  });

  it("collapses a missing tier and an unrecognised band rather than shipping them", () => {
    upgradeCardShown(null, "weird", "app_room");
    expect(captured[0].props).toEqual({ tier: "none", band: "other", source: "app_room" });
  });

  it("records a dismissal separately from a show", () => {
    upgradeCardDismissed("max", "top");
    expect(captured).toEqual([{ event: "upgrade_card_dismissed", props: { tier: "max", band: "top" } }]);
  });
});

describe("taking money", () => {
  it("records a preview with the plan, outcome and source", () => {
    upgradePreviewed("max", "preview", "app_settings");
    expect(captured[0]).toEqual({ event: "upgrade_previewed", props: { plan: "max", outcome: "preview", source: "app_settings" } });
  });

  it("fires 'upgrade_confirmed', 'plan_upgraded' and 'checkout_completed' only when money moved", () => {
    upgradeConfirmed("pro", "upgraded", "app_usage");
    expect(captured.map((c) => c.event)).toEqual(["upgrade_confirmed", "plan_upgraded", "checkout_completed"]);
    expect(captured[1].props).toEqual({ plan: "pro", source: "app_usage" });
    expect(captured[2].props).toEqual({ plan: "pro", source: "app_usage" });
  });

  it("fires only the honest outcome when the upgrade was refused", () => {
    upgradeConfirmed("max", "refused", "app_room");
    expect(captured.map((c) => c.event)).toEqual(["upgrade_confirmed"]);
    expect(captured[0].props?.outcome).toBe("refused");
  });

  it("never ships a plan name the allowlist does not know", () => {
    upgradeConfirmed("secret-internal-plan", "upgraded", "app_usage");
    expect(captured[0].props?.plan).toBe("other");
  });
});

describe("churn and retention", () => {
  it("records the cancel reason, which is the whole reason for the survey", () => {
    planCancelled("price", "pro");
    expect(captured).toEqual([{ event: "plan_cancelled", props: { reason: "price", plan: "pro" } }]);
  });

  it("folds an unexpected reason into 'other'", () => {
    planCancelled("my dog ate it" as never, "pro");
    expect(captured[0].props?.reason).toBe("other");
  });

  it("records staying, and a downgrade as from→to", () => {
    planKept("pro");
    planDowngraded("pro", "starter");
    expect(captured).toEqual([
      { event: "plan_kept", props: { plan: "pro" } },
      { event: "plan_downgraded", props: { from: "pro", to: "starter" } },
    ]);
  });

  it("names all three trial transitions", () => {
    trialTransition("started", null);
    trialTransition("converted", "pro");
    trialTransition("ended", "starter");
    expect(captured.map((c) => c.props?.to)).toEqual(["started", "converted", "ended"]);
    expect(captured[0].props?.plan).toBe("none");
  });
});

describe("the top of the funnel", () => {
  it("records which pricing surface was viewed", () => {
    pricingViewed("pricing_site");
    pricingViewed("plans_page");
    expect(captured.map((c) => c.props?.surface)).toEqual(["pricing_site", "plans_page"]);
  });

  it("records a buy click with its billing period", () => {
    planCtaClicked("teams", "annual");
    expect(captured).toEqual([{ event: "plan_cta_clicked", props: { plan: "teams", billing: "annual" } }]);
  });
});

describe("seats", () => {
  it("stays silent when nobody was added", () => {
    seatsAdded(0, 4);
    expect(captured).toEqual([]);
  });

  it("records growth with the delta and the new total", () => {
    seatsAdded(3, 10);
    expect(captured).toEqual([{ event: "seats_added", props: { added: 3, total: 10 } }]);
  });
});