// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { CloudUsage } from "../../electron/cloud-home.mjs";

vi.mock("@/state/store", () => ({ useStore: () => ({ state: { config: { cloudHome: true } }, dispatch: vi.fn() }) }));
vi.mock("./CloudUsageMeter", () => ({
  usageBridge: () => undefined,
  useUpgrade: () => ({ busy: null, note: null, start: vi.fn(), dialog: null, confirming: false }),
  NoteLine: () => null,
}));
vi.mock("@/lib/i18n", () => ({ t: (k: string, v?: any) => v ? `${k}:${JSON.stringify(v)}` : k }));
vi.mock("@/lib/upgrade-ladder", async (orig) => {
  const actual = await orig<typeof import("@/lib/upgrade-ladder")>();
  return { ...actual, ladderHeadline: () => "Headline", ladderBody: () => "Body" };
});

import { UpgradeLadderNotice } from "./UpgradeLadderNotice";

const usage = { tier: "starter", meters: [], upgrades: [{ tier: "pro", amount: 2900, currency: "usd" }], resetsAt: 0 } as unknown as CloudUsage;
const view = { reason: "seat-pressure", band: "near", meter: null, next: { tier: "pro", label: "Pro", amount: 2900, currency: "usd" }, path: "app", usedSeats: 9, maxSeats: 10 } as any;

describe("UpgradeLadderNotice", () => {
  it("renders seat pressure notice", () => {
    const html = renderToStaticMarkup(<UpgradeLadderNotice usage={usage} view={view} />);
    expect(html).toContain('data-upgrade-ladder="seat-pressure"');
    expect(html).toContain("Headline");
    expect(html).toContain("Body");
  });
});
