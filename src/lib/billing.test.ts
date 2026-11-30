// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/state/api";
import { billingNotConfigured, checkoutReturn, clearCheckoutReturn, planProductKey, rentalHoursProductKey } from "./billing";

afterEach(() => {
  window.history.replaceState(null, "", "/");
  vi.unstubAllGlobals();
});

describe("billing product keys", () => {
  it("maps a plan card's tier and period to the server's product key", () => {
    expect(planProductKey("individual", "pro-plus", false)).toBe("plan-individual-pro-plus-month");
    expect(planProductKey("teams", "team-ultra", true)).toBe("plan-teams-team-ultra-year");
    expect(planProductKey("enterprise", null, false)).toBeNull();
    expect(rentalHoursProductKey("nano")).toBe("cloud-hours-nano");
  });

  it("tells a missing-Stripe 503 apart from other checkout failures", () => {
    expect(billingNotConfigured(new ApiError("Billing is not configured on this server.", 503))).toBe(true);
    expect(billingNotConfigured(new ApiError("Stripe checkout failed.", 502))).toBe(false);
    expect(billingNotConfigured(new Error("offline"))).toBe(false);
  });
});

describe("checkout return params", () => {
  it("reads and clears the ?checkout= Stripe returns with", () => {
    window.history.replaceState(null, "", "/?checkout=success&session_id=cs_123&other=1");
    expect(checkoutReturn()).toEqual({ status: "success", sessionId: "cs_123" });
    clearCheckoutReturn();
    expect(checkoutReturn()).toBeNull();
    expect(window.location.search).toBe("?other=1");
    window.history.replaceState(null, "", "/?checkout=cancel");
    expect(checkoutReturn()).toEqual({ status: "cancel", sessionId: null });
    window.history.replaceState(null, "", "/");
    expect(checkoutReturn()).toBeNull();
  });
});
