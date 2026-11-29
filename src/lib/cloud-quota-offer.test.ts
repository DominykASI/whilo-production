import { describe, expect, it } from "vitest";

import { cloudQuotaReason, isCloudQuotaRefusal, type CloudQuotaStatus } from "./cloud-quota-offer";

const status = (over: Partial<CloudQuotaStatus> = {}): CloudQuotaStatus => ({
  month: "2026-11",
  resetsAt: "2026-12-01T00:00:00.000Z",
  usedMinutes: 0,
  tier: "personal",
  allowance: { hoursPerMonth: 80, concurrent: 2 },
  awake: 0,
  ...over,
});

describe("isCloudQuotaRefusal", () => {
  it("recognizes the 409 body code the server sends", () => {
    expect(isCloudQuotaRefusal({ body: { code: "cloud_quota", error: "no room" } })).toBe(true);
    expect(isCloudQuotaRefusal({ body: { code: "bot_limit" } })).toBe(false);
    expect(isCloudQuotaRefusal(new Error("cloud_quota"))).toBe(false);
    expect(isCloudQuotaRefusal(null)).toBe(false);
  });
});

describe("cloudQuotaReason", () => {
  it("names the hours ceiling when this month's count is spent", () => {
    expect(cloudQuotaReason(status({ usedMinutes: 80 * 60 }))).toBe("hours");
    expect(cloudQuotaReason(status({ usedMinutes: 80 * 60, awake: 0 }))).toBe("hours");
  });

  it("names the awake ceiling when every allowed computer is on", () => {
    expect(cloudQuotaReason(status({ awake: 2 }))).toBe("awake");
    expect(cloudQuotaReason(status({ awake: 3 }))).toBe("awake");
  });

  it("falls back to the generic line without a metered plan or a matching count", () => {
    expect(cloudQuotaReason(null)).toBe("generic");
    expect(cloudQuotaReason(status({ allowance: null }))).toBe("generic");
    expect(cloudQuotaReason(status({ awake: null }))).toBe("generic");
    expect(cloudQuotaReason(status({ usedMinutes: 10 }))).toBe("generic");
  });
});
