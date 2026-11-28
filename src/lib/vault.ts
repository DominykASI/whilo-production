import { normalizeLoginHost, type LoginBots, type LoginSummary } from "../../shared/logins";

/*
 * The Vault surface's view of Whilo's credential store. Whilo keeps one store of saved logins
 * (server/login-store.ts: site, sign-in hosts, username, password and optional 2FA key, sealed at
 * rest under its own key and never returned by any route) plus 1Password logins read through the
 * same list. This module only shapes that list for display; it holds no secrets and calls nothing.
 */

export type VaultKind = "login";

/** One Vault row: everything a person may see of a saved login. There is no secret field by design. */
export interface VaultEntry {
  id: string;
  kind: VaultKind;
  /** The registrable site, such as example.com. */
  site: string;
  hosts: string[];
  exactHost: boolean;
  username: string;
  hasTotp: boolean;
  source: LoginSummary["source"];
  bots: LoginBots;
  createdAt: number;
  lastUsedAt?: number;
  /** A 1Password login is changed in 1Password, never here. */
  readOnly: boolean;
}

export function vaultEntry(login: LoginSummary): VaultEntry {
  return {
    id: login.id,
    kind: "login",
    site: login.site,
    hosts: [...login.hosts],
    exactHost: login.exactHost,
    username: login.username,
    hasTotp: login.hasTotp,
    source: login.source,
    bots: login.bots,
    createdAt: login.createdAt,
    ...(login.lastUsedAt === undefined ? {} : { lastUsedAt: login.lastUsedAt }),
    readOnly: login.source === "1password",
  };
}

/** The Vault's rows, in the order the store already sorts them (site, then username). */
export function vaultEntries(logins: readonly LoginSummary[]): VaultEntry[] {
  return logins.map(vaultEntry);
}

/** Folded for search: no accents, no case. */
export const vaultFold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Whether an entry has `query` in what a person would look it up by (never a secret). */
export function matchesVaultQuery(entry: VaultEntry, query: string): boolean {
  const q = vaultFold(query.trim());
  if (!q) return true;
  return [entry.site, entry.username, ...entry.hosts]
    .filter((v): v is string => typeof v === "string" && v.length > 0)
    .some((v) => vaultFold(v).includes(q));
}

export function filterVaultEntries(entries: readonly VaultEntry[], query: string): VaultEntry[] {
  return entries.filter((entry) => matchesVaultQuery(entry, query));
}

/** The site field's client-side check, the same one the server makes (shared/logins normalizeLoginHost). */
export function vaultSiteHost(raw: string): string | null {
  return normalizeLoginHost(raw);
}
