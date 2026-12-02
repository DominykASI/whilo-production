import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { CLOUD_QUOTA_FILE, CLOUD_COMPUTER_ALLOWANCES, createCloudQuota } from "./cloud-quota.ts";

const dirs: string[] = [];
const dir = () => { const made = mkdtempSync(join(tmpdir(), "whilo-cloud-quota-")); dirs.push(made); return made; };
afterEach(() => { for (const made of dirs.splice(0)) rmSync(made, { recursive: true, force: true }); });

/** A fixed clock: 2026-11-10T12:00:00Z, mid-month. */
const NOV = Date.UTC(2026, 10, 10, 12);
const DEC = Date.UTC(2026, 11, 1);

describe("cloud computer quota", () => {
  it("counts nothing and refuses nothing on an install that is not a Cloud home", () => {
    const quota = createCloudQuota({ dataDir: dir(), cloudHome: false, tier: () => "starter", now: () => NOV });
    quota.addMinutes(10_000);
    expect(quota.usedMinutes()).toBe(0);
    expect(quota.refusal(99)).toBeNull();
    expect(quota.status().allowance).toBeNull();
    expect(quota.status().tier).toBeNull();
  });

  it("has no cap on a Cloud home whose plan names no listed tier", () => {
    for (const tier of [undefined, "team", "business", "something-new"]) {
      const quota = createCloudQuota({ dataDir: dir(), cloudHome: true, tier: () => tier, now: () => NOV });
      quota.addMinutes(1_000_000);
      expect(quota.refusal(99)).toBeNull();
      expect(quota.status().allowance).toBeNull();
    }
  });

  it("refuses once the month's included hours are used, with an upgrade message that names no provider", () => {
    const quota = createCloudQuota({ dataDir: dir(), cloudHome: true, tier: () => "starter", now: () => NOV });
    const hours = CLOUD_COMPUTER_ALLOWANCES.starter.hoursPerMonth;
    quota.addMinutes(hours * 60 - 1);
    expect(quota.refusal(0)).toBeNull();
    quota.addMinutes(1);
    const refused = quota.refusal(0);
    expect(refused?.code).toBe("cloud_quota");
    expect(refused?.error).toContain("cloud desktop hours");
    expect(refused?.error).toContain("Upgrade");
    expect(refused?.error).not.toMatch(/boat|daytona/i);
  });

  it("the hours ceiling follows the plan: a bigger plan has more", () => {
    const dataDir = dir();
    const used = CLOUD_COMPUTER_ALLOWANCES.starter.hoursPerMonth * 60;
    const starter = createCloudQuota({ dataDir, cloudHome: true, tier: () => "starter", now: () => NOV });
    starter.addMinutes(used);
    expect(starter.refusal(0)).not.toBeNull();
    // The same count on Pro+ is nowhere near its ceiling.
    const pro = createCloudQuota({ dataDir, cloudHome: true, tier: () => "pro", now: () => NOV });
    expect(pro.usedMinutes()).toBe(used);
    expect(pro.refusal(0)).toBeNull();
  });

  it("caps concurrent computers, but an already-awake owner adds none", () => {
    const quota = createCloudQuota({ dataDir: dir(), cloudHome: true, tier: () => "starter", now: () => NOV });
    // Starter runs one at once: a second owner is refused while the first is on.
    expect(quota.refusal(1, false)?.error).toContain("at once");
    // The awake owner itself may keep going.
    expect(quota.refusal(1, true)).toBeNull();
    // Nobody awake: the first computer always starts.
    expect(quota.refusal(0, false)).toBeNull();
  });

  it("persists the count across a restart, and starts the month over at the boundary", () => {
    const dataDir = dir();
    let clock = NOV;
    const first = createCloudQuota({ dataDir, cloudHome: true, tier: () => "starter", now: () => clock });
    first.addMinutes(90);
    expect(JSON.parse(readFileSync(join(dataDir, CLOUD_QUOTA_FILE), "utf8"))).toMatchObject({ month: "2026-11", minutes: 90 });

    const restarted = createCloudQuota({ dataDir, cloudHome: true, tier: () => "starter", now: () => clock });
    expect(restarted.usedMinutes()).toBe(90);

    clock = DEC;
    expect(restarted.usedMinutes()).toBe(0);
    restarted.addMinutes(5);
    expect(restarted.usedMinutes()).toBe(5);
    expect(JSON.parse(readFileSync(join(dataDir, CLOUD_QUOTA_FILE), "utf8"))).toMatchObject({ month: "2026-12", minutes: 5 });
  });

  it("a damaged file reads as an empty month rather than a crash", () => {
    const dataDir = dir();
    writeFileSync(join(dataDir, CLOUD_QUOTA_FILE), "{not json");
    const quota = createCloudQuota({ dataDir, cloudHome: true, tier: () => "starter", now: () => NOV });
    expect(quota.usedMinutes()).toBe(0);
  });

  it("Stripe-bought capacity extends the hours and can raise the metered tier", () => {
    const dataDir = dir();
    const hours = CLOUD_COMPUTER_ALLOWANCES.starter.hoursPerMonth;
    // Ten bought hours let a starter home run past its included ceiling.
    const quota = createCloudQuota({
      dataDir, cloudHome: true, tier: () => "starter", now: () => NOV,
      purchased: { tier: () => undefined, minutes: () => 600 },
    });
    quota.addMinutes(hours * 60);
    expect(quota.refusal(0)).toBeNull();
    expect(quota.status().purchasedMinutes).toBe(600);
    // An active cloud subscription on a bigger tier meters the bigger allowance even when the
    // Admin-named plan is smaller.
    const bigger = createCloudQuota({
      dataDir, cloudHome: true, tier: () => "starter", now: () => NOV,
      purchased: { tier: () => "pro", minutes: () => 0 },
    });
    expect(bigger.status().allowance).toEqual({ ...CLOUD_COMPUTER_ALLOWANCES.pro });
  });

  it("status reads the count against the ceiling for the admin/settings read", () => {
    const quota = createCloudQuota({ dataDir: dir(), cloudHome: true, tier: () => "pro", now: () => NOV });
    quota.addMinutes(30);
    const status = quota.status(2);
    expect(status).toMatchObject({
      month: "2026-11",
      tier: "pro",
      usedMinutes: 30,
      awake: 2,
      allowance: { hoursPerMonth: CLOUD_COMPUTER_ALLOWANCES.pro.hoursPerMonth, concurrent: CLOUD_COMPUTER_ALLOWANCES.pro.concurrent },
    });
    expect(status.resetsAt).toBe("2026-12-01T00:00:00.000Z");
  });

  it("meters a planless Cloud home against the trial minutes, one computer at a time", () => {
    const quota = createCloudQuota({ dataDir: dir(), cloudHome: true, tier: () => undefined, trialMinutes: () => 10, now: () => NOV });
    quota.addMinutes(9);
    expect(quota.refusal(0)).toBeNull();
    expect(quota.refusal(1)?.error).toContain("1 cloud computer");
    quota.addMinutes(1);
    const refused = quota.refusal(0);
    expect(refused?.code).toBe("cloud_quota");
    expect(refused?.error).toContain("10-minute cloud computer trial");
    expect(refused?.error).toContain("Upgrade");
  });

  it("a named plan beats the trial, and no trial means no cap as before", () => {
    const planned = createCloudQuota({ dataDir: dir(), cloudHome: true, tier: () => "starter", trialMinutes: () => 10, now: () => NOV });
    expect(planned.status().allowance).toEqual(CLOUD_COMPUTER_ALLOWANCES.starter);
    const bare = createCloudQuota({ dataDir: dir(), cloudHome: true, tier: () => undefined, now: () => NOV });
    bare.addMinutes(1_000_000);
    expect(bare.refusal(99)).toBeNull();
  });
});
