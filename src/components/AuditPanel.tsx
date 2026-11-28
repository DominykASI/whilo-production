import { useCallback, useEffect, useState } from "react";
import { ChevronRight, Loader2, RefreshCw } from "lucide-react";

import { api } from "@/state/store";
import { auditActorText, auditQuery, describeAuditEntry, AUDIT_ACTIONS, type AuditEntry, type AuditFilters } from "@/lib/audit";
import { cn } from "@/lib/cn";
import { intlLocale, t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";
import { Select } from "./Select";
import { Card } from "./SettingsPrimitives";

const inputClass = "rounded-lg border border-hairline/40 bg-inset px-3 py-2 text-[13px] text-ink placeholder:text-ink-secondary focus:outline-none [color-scheme:dark]";

function formatAuditValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "string") return value;
  const text = JSON.stringify(value);
  return text.length > 160 ? `${text.slice(0, 157)}…` : text;
}

export function AuditRow({ entry }: { entry: AuditEntry }) {
  const [open, setOpen] = useState(false);
  const detail = entry.changed?.length || entry.before || entry.after;
  const paths = entry.changed ?? Object.keys({ ...entry.before, ...entry.after });
  return (
    <li className="border-b border-hairline/20 py-2 text-[13px]" data-audit-entry={entry.action}>
      <div className="grid grid-cols-[auto_1fr] items-start gap-x-3">
        <time className="whitespace-nowrap tabular-nums text-ink-secondary" dateTime={entry.at}>{new Date(entry.at).toLocaleString(intlLocale())}</time>
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-medium text-ink">{auditActorText(entry)}</span>
            <span className="min-w-0 break-words text-ink">{describeAuditEntry(entry)}</span>
          </div>
          {detail && (
            <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="cursor-pointer mt-0.5 flex items-center gap-1 text-[12px] text-ink-secondary hover:text-ink">
              <ChevronRight size={12} className={cn("transition-transform", open && "rotate-90")} />
              {t("audit.changed", { paths: paths.join(", ") || "—" })}
            </button>
          )}
          {detail && open && (
            <dl className="mt-1 grid grid-cols-[auto_1fr_1fr] gap-x-3 gap-y-0.5 rounded-lg bg-inset p-2 text-[12px]">
              <dt />
              <dd className="text-ink-secondary">{t("audit.before")}</dd>
              <dd className="text-ink-secondary">{t("audit.after")}</dd>
              {paths.map((path) => (
                <div key={path} className="contents">
                  <dt className="font-mono text-ink-secondary">{path}</dt>
                  <dd className="min-w-0 break-all font-mono text-ink">{formatAuditValue(entry.before?.[path])}</dd>
                  <dd className="min-w-0 break-all font-mono text-ink">{formatAuditValue(entry.after?.[path])}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>
    </li>
  );
}

export function AuditPanel() {
  const [filters, setFilters] = useState<AuditFilters>({ action: "", from: "", to: "" });
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [days, setDays] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const query = auditQuery(filters);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const body = await api(`/api/audit${query}`) as { entries: AuditEntry[]; total: number; retentionDays: number };
      setEntries(body.entries);
      setTotal(body.total);
      setDays(body.retentionDays);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 250);
    return () => window.clearTimeout(timer);
  }, [load]);

  const set = (patch: Partial<AuditFilters>) => setFilters((current) => ({ ...current, ...patch }));
  return (
    <Card title={t("audit.title")} subtitle={t("audit.subtitle", { days: String(days ?? 180) })}>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-[12px] text-ink-secondary">
          {t("audit.action")}
          <Select value={filters.action} onChange={(e) => set({ action: e.target.value as AuditFilters["action"] })}>
            <option value="">{t("audit.action.all")}</option>
            {AUDIT_ACTIONS.map((action) => <option key={action} value={action}>{t(`audit.action.${action}` as LocaleKey)}</option>)}
          </Select>
        </label>
        <label className="flex flex-col gap-1 text-[12px] text-ink-secondary">
          {t("audit.from")}
          <input type="date" value={filters.from} max={filters.to || undefined} onChange={(e) => set({ from: e.target.value })} className={inputClass} />
        </label>
        <label className="flex flex-col gap-1 text-[12px] text-ink-secondary">
          {t("audit.to")}
          <input type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => set({ to: e.target.value })} className={inputClass} />
        </label>
        <button type="button" onClick={() => void load()} disabled={loading} aria-label={t("audit.refresh")} title={t("audit.refresh")} className="cursor-pointer rounded-md p-2 text-ink-secondary hover:bg-control hover:text-ink disabled:opacity-50">
          {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
        </button>
      </div>
      {error && <p role="alert" className="mt-3 text-[13px] text-danger">{t("audit.error", { message: error })}</p>}
      {!error && entries.length === 0 && !loading && <p className="mt-4 text-[13px] text-ink-secondary">{t("audit.empty")}</p>}
      {entries.length > 0 && (
        <ul className="mt-3 flex flex-col">
          {entries.map((entry, index) => <AuditRow key={`${entry.at}-${entry.groupId}-${index}`} entry={entry} />)}
        </ul>
      )}
      {total > entries.length && <p className="mt-3 text-[12px] text-ink-secondary">{t("audit.more", { shown: String(entries.length), total: String(total) })}</p>}
    </Card>
  );
}
