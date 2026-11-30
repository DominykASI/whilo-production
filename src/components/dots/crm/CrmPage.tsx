// Dots CRM: the openbot.run CRM surface — contacts table, pipeline stages and
// an activity feed — ported to this app's tokens. Honest scope: the server
// exposes the HighLevel *connection* (/api/highlevel) but no contacts route,
// so the records live in a localStorage store (crm-store.ts) and the header
// says so. Everything editable here really persists; nothing is faked as a
// server endpoint. When /api/crm lands, only the load/save calls change.
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Link2,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserMinus,
  UserPlus,
  UserRound,
  X,
} from "lucide-react";

import { cn } from "@/lib/cn";
import { t, activeLocale } from "@/lib/i18n";
import { localizedRelativeTime } from "@/lib/relative-time";
import { highLevelConnected, preloadHighLevelStatus } from "@/lib/highlevel-status";
import type { HighLevelStatus } from "@/lib/highlevel-sign-in";
import { useStore } from "@/state/store";
import {
  addCrmContact,
  adjacentStage,
  CRM_STAGES,
  crmStageCounts,
  filterCrmContacts,
  loadCrmState,
  moveCrmContact,
  persistCrmState,
  removeCrmContact,
  updateCrmContact,
  type CrmActivityItem,
  type CrmContact,
  type CrmContactInput,
  type CrmStage,
  type CrmState,
} from "./crm-store";
import "./dots-crm.css";

type CrmTab = "contacts" | "pipeline" | "activity";
/** "new" opens the empty form; a contact id opens that contact for editing; null closes the drawer. */
type DrawerTarget = "new" | string | null;

const ACTIVITY_ICON = {
  added: UserPlus,
  updated: Pencil,
  stage: ArrowRight,
  removed: UserMinus,
} as const;

function stageLabel(stage: CrmStage): string {
  return t(`dots.cr.stage.${stage}` as const);
}

function activityText(item: CrmActivityItem): string {
  if (item.kind === "stage") {
    const [from, to] = item.detail.split(" → ");
    const isStage = (value: string | undefined): value is CrmStage =>
      value !== undefined && (CRM_STAGES as readonly string[]).includes(value);
    if (isStage(from) && isStage(to)) {
      return t("dots.cr.act.stage", { name: item.contactName, from: stageLabel(from as CrmStage), to: stageLabel(to as CrmStage) });
    }
  }
  return t(item.kind === "stage" ? "dots.cr.act.updated" : `dots.cr.act.${item.kind}` as const, { name: item.contactName });
}

function ContactForm({ initial, onSubmit, onCancel, onDelete }: {
  initial: CrmContact | null;
  onSubmit: (input: CrmContactInput) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [form, setForm] = useState({
    name: initial?.name ?? "",
    company: initial?.company ?? "",
    email: initial?.email ?? "",
    phone: initial?.phone ?? "",
    stage: (initial?.stage ?? "lead") as CrmStage,
    owner: initial?.owner ?? "",
    tags: (initial?.tags ?? []).join(", "),
    notes: initial?.notes ?? "",
  });
  const set = (key: "name" | "company" | "email" | "phone" | "owner" | "tags" | "notes") =>
    (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const valid = form.name.trim().length > 0;
  const submit = () => {
    if (!valid) return;
    onSubmit({
      name: form.name,
      company: form.company,
      email: form.email,
      phone: form.phone,
      stage: form.stage,
      owner: form.owner,
      tags: form.tags.split(","),
      notes: form.notes,
    });
  };
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => { event.preventDefault(); submit(); }}
    >
      <label className="block">
        <span className="dcr-label">{t("dots.cr.field.name")}</span>
        <input className="dcr-field" value={form.name} onChange={set("name")} required autoFocus />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="dcr-label">{t("dots.cr.field.company")}</span>
          <input className="dcr-field" value={form.company} onChange={set("company")} />
        </label>
        <label className="block">
          <span className="dcr-label">{t("dots.cr.field.stage")}</span>
          <select className="dcr-field" value={form.stage} onChange={(event) => setForm((current) => ({ ...current, stage: event.target.value as CrmStage }))}>
            {CRM_STAGES.map((stage) => <option key={stage} value={stage}>{stageLabel(stage)}</option>)}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="dcr-label">{t("dots.cr.field.email")}</span>
          <input className="dcr-field" type="email" value={form.email} onChange={set("email")} />
        </label>
        <label className="block">
          <span className="dcr-label">{t("dots.cr.field.phone")}</span>
          <input className="dcr-field" value={form.phone} onChange={set("phone")} />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="dcr-label">{t("dots.cr.field.owner")}</span>
          <input className="dcr-field" value={form.owner} onChange={set("owner")} />
        </label>
        <label className="block">
          <span className="dcr-label">{t("dots.cr.field.tags")}</span>
          <input className="dcr-field" value={form.tags} onChange={set("tags")} placeholder={t("dots.cr.field.tagsHint")} />
        </label>
      </div>
      <label className="block">
        <span className="dcr-label">{t("dots.cr.field.notes")}</span>
        <textarea className="dcr-field min-h-[88px] resize-y" value={form.notes} onChange={set("notes")} />
      </label>
      <div className="mt-1 flex items-center gap-2">
        <button type="submit" className="dcr-btn dcr-btn-primary" disabled={!valid}>
          {t("common.save")}
        </button>
        <button type="button" className="dcr-btn" onClick={onCancel}>{t("common.cancel")}</button>
        {onDelete && (
          <button type="button" className="dcr-btn dcr-btn-danger ml-auto" onClick={onDelete}>
            <Trash2 size={13} aria-hidden="true" />{t("common.delete")}
          </button>
        )}
      </div>
    </form>
  );
}

export function CrmPage() {
  const { dispatch } = useStore();
  const [crm, setCrm] = useState<CrmState>(() => loadCrmState());
  const [tab, setTab] = useState<CrmTab>("contacts");
  const [query, setQuery] = useState("");
  const [stageFilter, setStageFilter] = useState<CrmStage | "all">("all");
  const [drawer, setDrawer] = useState<DrawerTarget>(null);
  const [highlevel, setHighlevel] = useState<HighLevelStatus | null>(null);

  useEffect(() => {
    let active = true;
    void preloadHighLevelStatus().then((status) => { if (active) setHighlevel(status); });
    return () => { active = false; };
  }, []);

  const commit = (next: CrmState) => {
    persistCrmState(next);
    setCrm(next);
  };

  const contacts = useMemo(() => filterCrmContacts(crm.contacts, { query, stage: stageFilter }), [crm.contacts, query, stageFilter]);
  const counts = useMemo(() => crmStageCounts(crm.contacts), [crm.contacts]);
  const editing = drawer && drawer !== "new" ? crm.contacts.find((contact) => contact.id === drawer) ?? null : null;
  const drawerOpen = drawer !== null;

  const saveContact = (input: CrmContactInput) => {
    commit(drawer === "new" || drawer === null ? addCrmContact(crm, input) : updateCrmContact(crm, drawer, input));
    setDrawer(null);
  };

  const hlState = highlevel?.state;
  const hlLabel = hlState === "connected"
    ? t("dots.cr.hl.connected", { name: highlevel?.location?.name ?? "HighLevel" })
    : hlState === "connecting"
      ? t("dots.cr.hl.connecting")
      : hlState === "needs-sign-in"
        ? t("dots.cr.hl.needsSignIn")
        : hlState === "unavailable"
          ? t("dots.cr.hl.unavailable")
          : t("dots.cr.hl.signedOut");

  return (
    <div className="dots-cr dots-crm relative flex h-full min-h-0 flex-col">
      <div className="dcr-scroll min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-6 py-6">
          <header className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-semibold tracking-tight">{t("dots.cr.title")}</h1>
                <span className="rounded-full border border-[#fbbf24]/40 bg-[#fbbf24]/10 px-2 py-0.5 text-[11px] font-medium text-[#fbbf24]">
                  {t("dots.cr.demo.badge")}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium",
                    highLevelConnected(highlevel)
                      ? "border-[#34d399]/40 bg-[#34d399]/10 text-[#34d399]"
                      : "border-[#1c2740] bg-[#0d1220] text-[#8b96b8]",
                  )}
                  title={t("dots.cr.hl.note")}
                >
                  <Link2 size={11} aria-hidden="true" />
                  {hlLabel}
                </span>
              </div>
              <p className="mt-1 max-w-xl text-[13px] text-[#8b96b8]">{t("dots.cr.subtitle")}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <div className="dcr-tabs" role="tablist" aria-label={t("dots.cr.title")}>
                {(["contacts", "pipeline", "activity"] as const).map((entry) => (
                  <button
                    key={entry}
                    type="button"
                    role="tab"
                    aria-selected={tab === entry}
                    className="dcr-tab"
                    onClick={() => setTab(entry)}
                  >
                    {t(`dots.cr.tab.${entry}` as const)}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="dcr-btn"
                onClick={() => dispatch({ type: "togglePlugins", open: true })}
              >
                {t("dots.cr.connect")}
              </button>
            </div>
          </header>

          {tab === "contacts" && (
            <section className="flex flex-col gap-4" aria-label={t("dots.cr.tab.contacts")}>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-full border border-[#1c2740] bg-[#0d1220] px-3.5 focus-within:border-[#007cf7] sm:max-w-xs">
                  <Search size={15} className="shrink-0 text-[#8b96b8]" aria-hidden="true" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={t("dots.cr.search.placeholder")}
                    aria-label={t("dots.cr.search.label")}
                    className="min-w-0 flex-1 bg-transparent text-[14px] text-[#e8ecf8] placeholder:text-[#8b96b8] focus:outline-none"
                  />
                  {query && (
                    <button type="button" onClick={() => setQuery("")} className="rounded p-0.5 text-[#8b96b8] hover:text-[#e8ecf8]" aria-label={t("common.close")}>
                      <X size={14} aria-hidden="true" />
                    </button>
                  )}
                </label>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("dots.cr.filter.label")}>
                  <button type="button" className="dcr-chip" aria-pressed={stageFilter === "all"} onClick={() => setStageFilter("all")}>
                    {t("dots.cr.filter.all")} <span className="opacity-60">{crm.contacts.length}</span>
                  </button>
                  {CRM_STAGES.map((stage) => (
                    <button key={stage} type="button" className="dcr-chip" aria-pressed={stageFilter === stage} onClick={() => setStageFilter(stage)}>
                      {stageLabel(stage)} <span className="opacity-60">{counts[stage]}</span>
                    </button>
                  ))}
                </div>
                <button type="button" className="dcr-btn dcr-btn-primary ml-auto" onClick={() => setDrawer("new")}>
                  <Plus size={14} aria-hidden="true" />{t("dots.cr.add")}
                </button>
              </div>

              {contacts.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#1c2740] bg-[#0d1220] px-6 py-16 text-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#1c2740] bg-[#111a2e]"><UserRound className="h-6 w-6 text-[#007cf7]" strokeWidth={1.5} /></span>
                  <p className="text-base font-medium">{t("dots.cr.empty.title")}</p>
                  <p className="max-w-sm text-sm text-[#8b96b8]">{t("dots.cr.empty.body")}</p>
                  <button type="button" className="dcr-btn dcr-btn-primary mt-2" onClick={() => setDrawer("new")}>
                    <Plus size={14} aria-hidden="true" />{t("dots.cr.add")}
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-[#1c2740] bg-[#0d1220]">
                  <table className="dcr-table">
                    <thead>
                      <tr>
                        <th>{t("dots.cr.col.name")}</th>
                        <th>{t("dots.cr.col.company")}</th>
                        <th>{t("dots.cr.col.email")}</th>
                        <th>{t("dots.cr.col.stage")}</th>
                        <th>{t("dots.cr.col.owner")}</th>
                        <th>{t("dots.cr.col.updated")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {contacts.map((contact) => (
                        <tr key={contact.id} onClick={() => setDrawer(contact.id)}>
                          <td>
                            <span className="font-medium">{contact.name}</span>
                            {contact.tags.length > 0 && (
                              <span className="ml-2 text-[11px] text-[#8b96b8]">{contact.tags.join(" · ")}</span>
                            )}
                          </td>
                          <td className="text-[#8b96b8]">{contact.company || "—"}</td>
                          <td className="text-[#8b96b8]">{contact.email || "—"}</td>
                          <td><span className="dcr-stage-dot" data-stage={contact.stage} aria-hidden="true" />{stageLabel(contact.stage)}</td>
                          <td className="text-[#8b96b8]">{contact.owner || "—"}</td>
                          <td className="text-[#8b96b8]">{localizedRelativeTime(contact.updatedAt, activeLocale())}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {tab === "pipeline" && (
            <section aria-label={t("dots.cr.tab.pipeline")}>
              <div className="flex gap-3 overflow-x-auto pb-2">
                {CRM_STAGES.map((stage) => {
                  const stageContacts = crm.contacts.filter((contact) => contact.stage === stage);
                  return (
                    <div key={stage} className="dcr-pipeline-col">
                      <header className="flex items-center justify-between px-1">
                        <h3 className="flex items-center gap-2 text-[13px] font-semibold">
                          <span className="dcr-stage-dot" data-stage={stage} aria-hidden="true" />
                          {stageLabel(stage)}
                        </h3>
                        <span className="rounded-full bg-[#111a2e] px-2 py-0.5 text-[11px] text-[#8b96b8]">{stageContacts.length}</span>
                      </header>
                      {stageContacts.length === 0 ? (
                        <p className="px-1 py-4 text-center text-[12px] text-[#8b96b8]">{t("dots.cr.pipeline.empty")}</p>
                      ) : (
                        stageContacts.map((contact) => {
                          const prev = adjacentStage(contact.stage, -1);
                          const next = adjacentStage(contact.stage, 1);
                          return (
                            <article key={contact.id} className="dcr-card">
                              <button type="button" className="block w-full text-left" onClick={() => setDrawer(contact.id)}>
                                <p className="truncate text-[13px] font-medium">{contact.name}</p>
                                <p className="truncate text-[12px] text-[#8b96b8]">{contact.company || contact.email || "—"}</p>
                              </button>
                              <div className="mt-2 flex items-center gap-1">
                                <button
                                  type="button"
                                  className="dcr-btn dcr-btn-icon"
                                  disabled={!prev}
                                  aria-label={t("dots.cr.move.prev", { stage: stageLabel(prev ?? contact.stage) })}
                                  onClick={() => commit(moveCrmContact(crm, contact.id, prev!))}
                                >
                                  <ArrowLeft size={12} aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  className="dcr-btn dcr-btn-icon"
                                  disabled={!next}
                                  aria-label={t("dots.cr.move.next", { stage: stageLabel(next ?? contact.stage) })}
                                  onClick={() => commit(moveCrmContact(crm, contact.id, next!))}
                                >
                                  <ArrowRight size={12} aria-hidden="true" />
                                </button>
                                <span className="ml-auto truncate text-[11px] text-[#8b96b8]">{localizedRelativeTime(contact.updatedAt, activeLocale())}</span>
                              </div>
                            </article>
                          );
                        })
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {tab === "activity" && (
            <section aria-label={t("dots.cr.tab.activity")}>
              {crm.activity.length === 0 ? (
                <div className="rounded-2xl border border-[#1c2740] bg-[#0d1220] px-6 py-12 text-center text-sm text-[#8b96b8]">
                  {t("dots.cr.activity.empty")}
                </div>
              ) : (
                <ol className="flex flex-col gap-2">
                  {[...crm.activity].reverse().map((item) => {
                    const Icon = ACTIVITY_ICON[item.kind];
                    return (
                      <li key={item.id} className="flex items-start gap-3 rounded-xl border border-[#1c2740] bg-[#0d1220] px-4 py-3">
                        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#007cf7]/15 text-[#007cf7]">
                          <Icon size={14} aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px]">{activityText(item)}</p>
                          {item.kind === "stage" && item.detail && (
                            <p className="text-[11px] text-[#8b96b8]">{item.detail}</p>
                          )}
                        </div>
                        <span className="shrink-0 text-[11px] text-[#8b96b8]">{localizedRelativeTime(item.at, activeLocale())}</span>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          )}
        </div>
      </div>

      {drawerOpen && (
        <aside className="dcr-drawer dcr-scroll" aria-label={drawer === "new" ? t("dots.cr.add") : t("dots.cr.edit")}>
          <header className="flex items-center justify-between border-b border-[#1c2740] px-5 py-4">
            <h2 className="text-[15px] font-semibold">{drawer === "new" ? t("dots.cr.add") : t("dots.cr.edit")}</h2>
            <button type="button" className="rounded-lg p-1.5 text-[#8b96b8] hover:bg-[#111a2e] hover:text-[#e8ecf8]" onClick={() => setDrawer(null)} aria-label={t("common.close")}>
              <X size={16} aria-hidden="true" />
            </button>
          </header>
          <div className="px-5 py-4">
            <ContactForm
              key={drawer === "new" ? "new" : drawer}
              initial={editing}
              onSubmit={saveContact}
              onCancel={() => setDrawer(null)}
              onDelete={editing ? () => { commit(removeCrmContact(crm, editing.id)); setDrawer(null); } : undefined}
            />
          </div>
        </aside>
      )}
    </div>
  );
}
