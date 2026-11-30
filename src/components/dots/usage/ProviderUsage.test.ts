import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { InstanceInfo } from "@/state/store";

vi.mock("@/state/store", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/state/store")>(),
  useStore: () => ({ state: { instances: [] }, dispatch: vi.fn() }),
}));

import { engineDriverKind } from "./engine-usage";
import { providerMetaChips, ProviderUsageRings } from "./ProviderUsage";

const instance = (over: Partial<InstanceInfo>): InstanceInfo => ({
  instanceId: "codex",
  driverKind: "codex",
  displayName: "Codex",
  snapshot: { state: "available", authenticated: true },
  models: { default: "gpt-5", options: [] },
  ...over,
} as InstanceInfo);

describe("engineDriverKind", () => {
  it("reads the driver kind out of an engine group key", () => {
    expect(engineDriverKind({ key: "engine:claudeAgent", label: "claudeAgent" })).toBe("claudeAgent");
    expect(engineDriverKind({ key: "engine:codex", label: "codex" })).toBe("codex");
  });

  it("falls back to the label when the key is not engine-scoped", () => {
    expect(engineDriverKind({ key: "total", label: "codex" })).toBe("codex");
  });
});

describe("providerMetaChips", () => {
  it("reports only the limits and status the instance snapshot carries", () => {
    expect(providerMetaChips(undefined)).toEqual([]);
    expect(providerMetaChips(instance({}))).toEqual([]);
    const chips = providerMetaChips(instance({
      trialCredit: "used_up",
      access: "api",
      policy: { organizationName: "Acme", reason: "managed" },
      snapshot: { state: "available", authenticated: true, billing: "metered" },
    }));
    expect(chips).toContain("Trial credit used up");
    expect(chips).toContain("Managed by Acme");
    expect(chips).toContain("API key");
    expect(chips).toContain("Metered billing");
  });
});

describe("ProviderUsageRings", () => {
  it("renders the section shell and its loading state without a settled read", () => {
    const html = renderToStaticMarkup(createElement(ProviderUsageRings, { resetsAt: null }));
    expect(html).toContain("Usage by provider");
    expect(html).toContain("Loading provider usage");
  });
});
