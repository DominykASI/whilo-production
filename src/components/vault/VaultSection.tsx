import { useEffect, useMemo, useState } from "react";
import { KeyRound, Loader2, LockKeyhole, Plus, Search, ShieldCheck, Trash2 } from "lucide-react";

import type { LoginBots, LoginSummary } from "../../../shared/logins";
import { t } from "@/lib/i18n";
import { addLogin, deleteLogin, listLogins } from "@/lib/logins";
import { relativeTime } from "@/lib/memory";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { filterVaultEntries, vaultEntries, vaultSiteHost, type VaultEntry } from "@/lib/vault";
import { useStore } from "@/state/store";
import { LoginBotPicker, LoginForm } from "../LoginForm";
import { Card } from "../SettingsPrimitives";

// Security: a row never shows the password or the 2FA key, which no route returns; a saved secret is only ever
// replaced, by saving the same login again. 1Password rows are read-only here: they change in 1Password.

const SOURCE_KEYS = {
  card: "vault.source.card",
  settings: "vault.source.settings",
  "1password": "vault.source.1password",
} as const;

const ROW_BUTTON = "flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[12px] text-ink-secondary hover:bg-control hover:text-ink disabled:opacity-50";

export function VaultSection() {
  const { state } = useStore();
  const ownerOrAdmin = useOwnerOrAdmin();
  const bots = state.bots.map((bot) => ({ id: bot.id, name: bot.name }));
  const [logins, setLogins] = useState<LoginSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [site, setSite] = useState("");
  const [addBots, setAddBots] = useState<LoginBots>("all");
  const [addExact, setAddExact] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const answer = await listLogins();
      setLogins(answer.logins);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : t("vault.loadError"));
    }
  };
  useEffect(() => { if (ownerOrAdmin) void load(); }, [ownerOrAdmin]);

  const entries = useMemo(() => vaultEntries(logins ?? []), [logins]);
  const shown = useMemo(() => filterVaultEntries(entries, query), [entries, query]);

  if (ownerOrAdmin === false) {
    return <Card title={t("vault.title")} subtitle={t("vault.adminOnly")} />;
  }

  const botNames = (value: LoginBots) => {
    if (value === "all") return t("vault.access.all");
    const names = value.flatMap((id) => bots.find((bot) => bot.id === id)?.name ?? []);
    return names.length ? names.join(", ") : t("vault.access.none");
  };
  const remove = async (id: string) => {
    if (deleting !== id) { setDeleting(id); return; }
    setBusy(true);
    try {
      await deleteLogin(id);
      setDeleting(null);
      await load();
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : t("vault.deleteError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title={t("vault.title")} subtitle={t("vault.subtitle")}>
      <div className="flex flex-col gap-3" aria-busy={logins === null || busy} data-vault>
        {state.config?.cloudHome === true && <p className="text-[12px] leading-relaxed text-ink-secondary">{t("vault.cloudOwn")}</p>}
        {logins !== null && entries.length > 0 && (
          <label className="flex items-center gap-2 rounded-lg border border-hairline/60 bg-inset px-3 py-1.5">
            <Search size={13} aria-hidden="true" className="shrink-0 text-ink-tertiary" />
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
              placeholder={t("vault.search")} aria-label={t("vault.search")}
              className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-tertiary" />
          </label>
        )}
        {logins === null && !error && <p className="text-[12px] text-ink-secondary">{t("vault.loading")}</p>}
        {logins !== null && entries.length === 0 && !adding && <p className="text-[12px] leading-relaxed text-ink-secondary">{t("vault.empty")}</p>}
        {logins !== null && entries.length > 0 && shown.length === 0 && <p className="text-[12px] leading-relaxed text-ink-secondary">{t("vault.emptyFiltered")}</p>}
        {shown.length > 0 && (
          <ul className="divide-y divide-hairline/30" data-vault-list>
            {shown.map((entry) => (
              <VaultRow key={entry.id} entry={entry} botNames={botNames} deleting={deleting === entry.id} busy={busy}
                onDelete={() => void remove(entry.id)} />
            ))}
          </ul>
        )}
        {adding ? (
          <div className="rounded-lg bg-inset/60 p-3">
            <LoginForm site={{ value: site, onChange: setSite }} submitLabel={t("vault.save")} autoFocus
              onCancel={() => setAdding(false)}
              onSubmit={async (fields) => {
                const host = vaultSiteHost(site);
                if (!host) throw new Error(t("vault.siteInvalid"));
                await addLogin(host, fields, addBots, addExact);
                setAdding(false);
                setSite("");
                setAddBots("all");
                setAddExact(false);
                await load();
              }}>
              <ExactHostChoice checked={addExact} onChange={setAddExact} label={t("vault.exactHost")} />
              <LoginBotPicker value={addBots} onChange={setAddBots} bots={bots} />
            </LoginForm>
          </div>
        ) : (
          <button type="button" className="ui-button ui-button-md self-start" disabled={logins === null}
            onClick={() => { setDeleting(null); setAdding(true); }}>
            <Plus size={14} />{t("vault.add")}
          </button>
        )}
        <p className="flex items-start gap-1 text-[12px] leading-snug text-ink-tertiary">
          <LockKeyhole size={11} aria-hidden="true" className="mt-[3px] shrink-0" /> {t("vault.private")}
        </p>
        {error && <p role="alert" className="text-[12px] text-danger">{error}</p>}
      </div>
    </Card>
  );
}

function VaultRow({ entry, botNames, deleting, busy, onDelete }: {
  entry: VaultEntry;
  botNames: (value: LoginBots) => string;
  deleting: boolean;
  busy: boolean;
  onDelete: () => void;
}) {
  return (
    <li className="flex flex-col gap-2 py-2.5" data-vault-row={entry.site}>
      <div className="flex min-w-0 items-start gap-2">
        <KeyRound size={14} aria-hidden="true" className="mt-[3px] shrink-0 text-ink-tertiary" />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
            <span dir="ltr" className="truncate text-[13px] font-medium text-ink" title={entry.site}>{entry.site}</span>
            <span className="rounded-full bg-ink/[0.07] px-1.5 text-[11px] text-ink-secondary">{t("vault.kind.login")}</span>
            {entry.hasTotp && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-ink/[0.07] px-1.5 text-[11px] text-ink-secondary">
                <ShieldCheck size={11} aria-hidden="true" />{t("vault.twoFactor")}
              </span>
            )}
            {entry.readOnly && <span className="rounded-full bg-ink/[0.07] px-1.5 text-[11px] text-ink-secondary">{t("vault.readOnly")}</span>}
          </div>
          <div dir="auto" className="truncate text-[12px] text-ink-secondary">{entry.username || t("vault.noUsername")}</div>
          {signInHostsLine(entry) && <div dir="ltr" className="truncate text-[12px] text-ink-tertiary" data-vault-hosts>{signInHostsLine(entry)}</div>}
          <div className="mt-0.5 text-[12px] leading-snug text-ink-tertiary">
            {[
              t(SOURCE_KEYS[entry.source]),
              botNames(entry.bots),
              t("vault.created", { when: relativeTime(entry.createdAt) }),
              entry.lastUsedAt ? t("vault.used", { when: relativeTime(entry.lastUsedAt) }) : t("vault.neverUsed"),
            ].join(" · ")}
          </div>
        </div>
        {!entry.readOnly && (
          <button type="button" className={ROW_BUTTON} disabled={busy} onClick={onDelete}
            aria-label={deleting ? t("vault.deleteConfirm") : t("vault.deleteFor", { site: entry.site })}>
            {busy && deleting ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
            {deleting ? t("vault.deleteConfirm") : t("vault.delete")}
          </button>
        )}
      </div>
    </li>
  );
}

/** Where a login signs in beyond its site's own pages, or that it is kept to those hosts. */
function signInHostsLine(entry: VaultEntry): string | null {
  if (entry.exactHost) return t("vault.onlyOn", { hosts: entry.hosts.join(", ") });
  const elsewhere = entry.hosts.filter((host) => host !== entry.site);
  return elsewhere.length ? t("vault.signsInOn", { hosts: elsewhere.join(", ") }) : null;
}

function ExactHostChoice({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return (
    <label className="flex items-start gap-2 text-[13px] leading-snug text-ink">
      <input type="checkbox" name="exactHost" className="mt-[2px]" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      {label}
    </label>
  );
}

