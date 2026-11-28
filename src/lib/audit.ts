import { t } from "./i18n";
import { en, type LocaleKey } from "@/locales";

export const AUDIT_ACTIONS = ["channel.create", "channel.update", "channel.delete"] as const;
export type AuditAction = typeof AUDIT_ACTIONS[number];

export interface AuditEntry {
  at: string;
  actor: string;
  via?: "bot";
  action: AuditAction;
  groupId: string;
  name?: string;
  changed?: string[];
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

export interface AuditFilters {
  action: "" | AuditAction;
  from: string;
  to: string;
}

export function auditQuery(filters: AuditFilters): string {
  const params = new URLSearchParams();
  if (filters.action) params.set("action", filters.action);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  const query = params.toString();
  return query ? `?${query}` : "";
}

function known(key: string): key is LocaleKey {
  return Object.hasOwn(en, key);
}

/** One sentence per row: who, what happened to which room. */
export function describeAuditEntry(entry: AuditEntry): string {
  const key = `audit.action.${entry.action}`;
  const action = known(key) ? t(key) : entry.action;
  return entry.name ? `${action}: ${entry.name}` : action;
}

export function auditActorText(entry: Pick<AuditEntry, "actor" | "via">): string {
  return entry.via === "bot" ? `${entry.actor} · ${t("audit.via.bot")}` : entry.actor;
}
