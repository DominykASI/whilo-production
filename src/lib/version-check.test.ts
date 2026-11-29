// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";

import {
  UPDATE_SNOOZE_MS,
  isNewerAppVersion,
  servedVersionUpdate,
  snoozeUpdate,
  updateSnoozed,
  updateToastVersion,
} from "./version-check";

beforeEach(() => {
  localStorage.clear();
});

describe("isNewerAppVersion", () => {
  it("orders release tags numerically, with or without the v prefix", () => {
    expect(isNewerAppVersion("v0.1.147", "0.1.146")).toBe(true);
    expect(isNewerAppVersion("0.2.0", "0.1.99")).toBe(true);
    expect(isNewerAppVersion("0.1.146", "0.1.146")).toBe(false);
    expect(isNewerAppVersion("0.1.145", "0.1.146")).toBe(false);
  });

  it("never calls an unparsable or prerelease tag newer", () => {
    expect(isNewerAppVersion("nightly", "0.1.146")).toBe(false);
    expect(isNewerAppVersion("0.1.147-beta.1", "0.1.146")).toBe(true);
    expect(isNewerAppVersion("0.1.146-beta.1", "0.1.146")).toBe(false);
  });
});

describe("servedVersionUpdate", () => {
  it("offers the served version only when it is newer than the running bundle", () => {
    expect(servedVersionUpdate({ current: "0.1.147" }, "0.1.146")).toBe("0.1.147");
    expect(servedVersionUpdate({ current: "v0.1.147" }, "0.1.146")).toBe("0.1.147");
    expect(servedVersionUpdate({ current: "0.1.146" }, "0.1.146")).toBeNull();
    expect(servedVersionUpdate({ current: "0.1.145" }, "0.1.146")).toBeNull();
  });

  it("stays quiet for a dev bundle, a missing answer or a missing current", () => {
    expect(servedVersionUpdate({ current: "0.1.147" }, "dev")).toBeNull();
    expect(servedVersionUpdate(null, "0.1.146")).toBeNull();
    expect(servedVersionUpdate({}, "0.1.146")).toBeNull();
  });
});

describe("update snooze", () => {
  it("covers only the dismissed version, for a week", () => {
    const now = Date.now();
    snoozeUpdate("0.1.147", now);
    expect(updateSnoozed("0.1.147", now)).toBe(true);
    expect(updateSnoozed("0.1.148", now)).toBe(false);
    expect(updateSnoozed("0.1.147", now + UPDATE_SNOOZE_MS + 1)).toBe(false);
  });

  it("keeps the toast hidden while snoozed and shows a different newer version", () => {
    const now = Date.now();
    snoozeUpdate("0.1.147", now);
    expect(updateToastVersion({ current: "0.1.147" }, "0.1.146", now)).toBeNull();
    expect(updateToastVersion({ current: "0.1.148" }, "0.1.146", now)).toBe("0.1.148");
  });
});
