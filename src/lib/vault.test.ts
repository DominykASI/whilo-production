import { describe, expect, it } from "vitest";

import type { LoginSummary } from "../../shared/logins";
import { filterVaultEntries, matchesVaultQuery, vaultEntries, vaultEntry, vaultSiteHost } from "./vault";

const LOGIN: LoginSummary = {
  id: "l1",
  site: "example.com",
  hosts: ["example.com", "login.example.com"],
  exactHost: false,
  username: "alice@example.com",
  hasTotp: true,
  source: "card",
  bots: ["pepper"],
  createdAt: 1_700_000_000_000,
  lastUsedAt: 1_700_000_100_000,
};

describe("vaultEntry", () => {
  it("carries only what a person may see: no secret field exists on the row", () => {
    const entry = vaultEntry(LOGIN);
    expect(entry).toMatchObject({
      id: "l1",
      kind: "login",
      site: "example.com",
      hosts: ["example.com", "login.example.com"],
      exactHost: false,
      username: "alice@example.com",
      hasTotp: true,
      source: "card",
      bots: ["pepper"],
      createdAt: LOGIN.createdAt,
      lastUsedAt: LOGIN.lastUsedAt,
      readOnly: false,
    });
    expect("password" in entry).toBe(false);
    expect("totp" in entry).toBe(false);
    expect("secret" in entry).toBe(false);
  });

  it("marks a 1Password login read-only and omits an absent lastUsedAt", () => {
    const { lastUsedAt: _drop, ...noUse } = LOGIN;
    const entry = vaultEntry({ ...noUse, source: "1password", bots: "all" });
    expect(entry.readOnly).toBe(true);
    expect("lastUsedAt" in entry).toBe(false);
  });
});

describe("vaultEntries", () => {
  it("keeps the store's order and shapes every row", () => {
    const second: LoginSummary = { ...LOGIN, id: "l2", site: "other.org", username: "bob" };
    const entries = vaultEntries([LOGIN, second]);
    expect(entries.map((e) => e.id)).toEqual(["l1", "l2"]);
    expect(entries.every((e) => e.kind === "login")).toBe(true);
  });
});

describe("matchesVaultQuery", () => {
  const entry = vaultEntry(LOGIN);

  it("matches an empty query and folds case and accents", () => {
    expect(matchesVaultQuery(entry, "")).toBe(true);
    expect(matchesVaultQuery(entry, "  ")).toBe(true);
    expect(matchesVaultQuery(entry, "EXAMPLE")).toBe(true);
    expect(matchesVaultQuery(entry, "alice@")).toBe(true);
    expect(matchesVaultQuery(entry, "login.example")).toBe(true);
  });

  it("folds accents on both sides", () => {
    const accented = vaultEntry({ ...LOGIN, site: "café.example", username: "josé" });
    expect(matchesVaultQuery(accented, "cafe")).toBe(true);
    expect(matchesVaultQuery(accented, "JOSE")).toBe(true);
  });

  it("does not match what is not shown", () => {
    expect(matchesVaultQuery(entry, "pepper")).toBe(false);
    expect(matchesVaultQuery(entry, "totp")).toBe(false);
    expect(matchesVaultQuery(entry, "card")).toBe(false);
  });
});

describe("filterVaultEntries", () => {
  it("returns only the matching rows", () => {
    const entries = vaultEntries([LOGIN, { ...LOGIN, id: "l2", site: "other.org", username: "bob" }]);
    expect(filterVaultEntries(entries, "other").map((e) => e.id)).toEqual(["l2"]);
    expect(filterVaultEntries(entries, "")).toHaveLength(2);
  });
});

describe("vaultSiteHost", () => {
  it("accepts what the server accepts and refuses the rest", () => {
    expect(vaultSiteHost("accounts.example.com")).toBe("accounts.example.com");
    expect(vaultSiteHost("https://login.example.com/signin")).toBe("login.example.com");
    expect(vaultSiteHost("not a site")).toBeNull();
    expect(vaultSiteHost("")).toBeNull();
    expect(vaultSiteHost("ftp://example.com")).toBeNull();
  });
});
