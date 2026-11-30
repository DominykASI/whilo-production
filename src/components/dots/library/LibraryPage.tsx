// Dots Library: one shelf for everything a workspace can add — automation
// templates (the real AutomationGallery, which creates routines through
// POST /api/routines), bot presets (GET /api/bot-presets, created through the
// same draft pipeline the New bot dialog uses) and shared assets (the community
// team catalog and the organization's packages). Every action hits a real
// endpoint; nothing on this page is a mock.
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { Bot, Check, Library, Loader2, Plus, Search, Sparkles, Users, Workflow, X } from "lucide-react";

import { t } from "@/lib/i18n";
import { useShowThreads } from "@/lib/thread-preferences";
import {
  chosenPreset,
  presetDraftPatch,
  presetPictureFile,
  presetSummaryLines,
  type BotPreset,
} from "@/lib/bot-presets";
import { BotCreationDraft } from "@/lib/bot-creation-draft";
import { createConfiguredBot } from "@/lib/create-configured-bot";
import { announceNewBot, freeName, reportsToFor, startingTemplate, type BotDefaultsAnswer } from "@/lib/new-bot";
import { currentTeamPeople } from "@/state/team-people";
import { api, useStore, type Bot as BotRecord, type Group } from "@/state/store";
import type { Routine } from "@/lib/routines";
import { AutomationGallery } from "@/components/automations/AutomationGallery";
import "./dots-library.css";

type LibraryTab = "automations" | "templates" | "shared";

interface CatalogTeam {
  slug: string;
  name: string;
  summary: string;
  category: string;
  members?: number;
  skills?: string[];
  requires?: { apps?: string[] };
}

interface Catalog { repositoryUrl: string; teams: CatalogTeam[] }

interface OrgPackage {
  packageId: string;
  name: string;
  tagline: string;
  publisher: { name: string; self: boolean };
  installed: unknown;
  contents?: { bots?: number; skills?: number; presets?: number; routines?: number };
}

interface OrgListing { organization: { id: string; name: string } | null; packages: OrgPackage[] }

type SharedEntry =
  | { kind: "team"; id: string; name: string; description: string; category: string; author: string; meta: string; team: CatalogTeam }
  | { kind: "org"; id: string; name: string; description: string; category: string; author: string; meta: string; pkg: OrgPackage };

function PresetCard({ preset, busy, done, onUse }: { preset: BotPreset; busy: boolean; done: boolean; onUse: (preset: BotPreset) => void }) {
  const lines = presetSummaryLines(preset).slice(0, 3);
  return (
    <article className="dlb-card" data-bot-preset={preset.id}>
      <div className="dlb-glyph"><span className="dlb-glyph-box"><Bot size={20} strokeWidth={1.5} /></span></div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 truncate text-sm font-semibold">{preset.name}</h3>
          <span className="dlb-chip shrink-0">{preset.packageName}</span>
        </div>
        {preset.description && <p className="line-clamp-2 text-[13px] text-[#8b96b8]">{preset.description}</p>}
        <ul className="flex flex-col gap-0.5 text-[12px] text-[#8b96b8]">
          {lines.map((line) => <li key={line} className="truncate">{line}</li>)}
        </ul>
        <div className="mt-auto flex items-center justify-between gap-3 pt-3">
          <span className="truncate text-[11px] text-[#8b96b8]">
            {preset.skills.length > 0 ? t("dots.lb.skills", { count: preset.skills.length }) : preset.release}
          </span>
          <button
            type="button"
            disabled={busy || done}
            onClick={() => onUse(preset)}
            className={done ? "dlb-btn shrink-0" : "dlb-btn dlb-btn-primary shrink-0"}
            style={done ? { background: "rgba(52,211,153,0.15)", color: "#34d399", borderColor: "transparent" } : undefined}
          >
            {done ? <Check size={13} aria-hidden="true" /> : null}
            {done ? t("dots.lb.templates.added") : busy ? t("dots.lb.templates.adding") : t("dots.lb.templates.use")}
          </button>
        </div>
      </div>
    </article>
  );
}

function SharedCard({ entry, busy, done, onAction }: {
  entry: SharedEntry;
  busy: boolean;
  done: boolean;
  onAction: (entry: SharedEntry) => void;
}) {
  const Icon = entry.kind === "team" ? Users : Library;
  return (
    <article className="dlb-card" data-shared-entry={`${entry.kind}:${entry.id}`}>
      <div className="dlb-glyph"><span className="dlb-glyph-box"><Icon size={20} strokeWidth={1.5} /></span></div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 truncate text-sm font-semibold">{entry.name}</h3>
          <span className="dlb-chip shrink-0">{entry.category}</span>
        </div>
        <p className="line-clamp-2 text-[13px] text-[#8b96b8]">{entry.description}</p>
        <div className="mt-auto flex items-center justify-between gap-3 pt-3">
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-[11px] text-[#8b96b8]">{entry.author}</span>
            <span className="text-[11px] text-[#8b96b8]">{entry.meta}</span>
          </div>
          <button type="button" disabled={busy || done} onClick={() => onAction(entry)} className="dlb-btn dlb-btn-primary shrink-0">
            {done ? <Check size={13} aria-hidden="true" /> : <Plus size={13} aria-hidden="true" />}
            {done ? t("dots.lb.shared.added") : busy ? t("dots.lb.shared.adding") : entry.kind === "team" ? t("dots.lb.shared.browse") : t("dots.lb.shared.add")}
          </button>
        </div>
      </div>
    </article>
  );
}

export function LibraryPage() {
  const { state, dispatch } = useStore();
  const showThreads = useShowThreads();
  const [tab, setTab] = useState<LibraryTab>("automations");

  const [presets, setPresets] = useState<BotPreset[]>([]);
  const [presetsLoading, setPresetsLoading] = useState(true);
  const [presetBusy, setPresetBusy] = useState<string | null>(null);
  const [presetDone, setPresetDone] = useState<ReadonlySet<string>>(new Set());
  const [presetError, setPresetError] = useState("");
  const [presetQuery, setPresetQuery] = useState("");

  const [teams, setTeams] = useState<CatalogTeam[]>([]);
  const [packages, setPackages] = useState<OrgPackage[]>([]);
  const [sharedLoading, setSharedLoading] = useState(true);
  const [sharedBusy, setSharedBusy] = useState<string | null>(null);
  const [sharedDone, setSharedDone] = useState<ReadonlySet<string>>(new Set());
  const [sharedError, setSharedError] = useState("");
  const [sharedQuery, setSharedQuery] = useState("");
  const deferredPresetQuery = useDeferredValue(presetQuery);
  const deferredSharedQuery = useDeferredValue(sharedQuery);

  useEffect(() => {
    let active = true;
    void api<{ presets: BotPreset[] }>("/api/bot-presets", { background: true })
      .then((result) => { if (active && Array.isArray(result?.presets)) setPresets(result.presets); })
      .catch(() => undefined)
      .finally(() => { if (active) setPresetsLoading(false); });
    return () => { active = false; };
  }, []);

  const loadShared = useCallback(() => {
    setSharedLoading(true);
    void Promise.allSettled([
      api<Catalog>("/api/team-library/catalog", { background: true }).then((catalog) => { if (Array.isArray(catalog?.teams)) setTeams(catalog.teams); }),
      api<OrgListing>("/api/org-library", { background: true }).then((listing) => { if (Array.isArray(listing?.packages)) setPackages(listing.packages); }),
    ]).finally(() => setSharedLoading(false));
  }, []);

  useEffect(() => { loadShared(); }, [loadShared]);

  /** Creates a real bot from a preset through the same draft pipeline the New bot dialog uses. */
  const usePreset = async (preset: BotPreset) => {
    if (presetBusy || state.botCreationPending) return;
    setPresetBusy(preset.id);
    setPresetError("");
    dispatch({ type: "botCreationPending", on: true });
    try {
      const answer = await api<BotDefaultsAnswer>("/api/bot-defaults");
      const template = startingTemplate(answer, true);
      template.profile.name = freeName(preset.bot.name?.trim() || preset.name, state.bots);
      const seeded = new BotCreationDraft(template, () => {});
      try {
        seeded.patch(presetDraftPatch(preset));
        seeded.choosePreset(chosenPreset(preset));
        const picture = presetPictureFile(preset);
        if (picture) {
          try {
            seeded.patch({ avatarUrl: await seeded.uploadAvatar(picture), avatarCrop: preset.bot.appearance!.avatar!.crop });
          } catch {
            // The preset's picture is a nicety: a bot without it is still the preset's bot.
          }
        }
        const team = currentTeamPeople();
        const { bot, warnings } = await createConfiguredBot(
          seeded,
          undefined,
          undefined,
          undefined,
          undefined,
          team ? reportsToFor(null, seeded.bot.section, state.bots, team) ?? undefined : undefined,
        );
        announceNewBot(dispatch, bot, warnings, { showThreads, source: "preset" });
        setPresetDone((current) => new Set(current).add(preset.id));
      } finally {
        seeded.dispose();
      }
    } catch (failure) {
      setPresetError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      dispatch({ type: "botCreationPending", on: false });
      setPresetBusy(null);
    }
  };

  const sharedEntries = useMemo<SharedEntry[]>(() => {
    const rows: SharedEntry[] = [];
    for (const team of teams) {
      rows.push({
        kind: "team", id: `team:${team.slug}`, name: team.name, description: team.summary,
        category: team.category || "team", author: t("dots.lb.shared.community"),
        meta: team.members ? t("dots.lb.shared.members", { count: team.members }) : t("dots.lb.shared.team"), team,
      });
    }
    for (const pkg of packages) {
      const parts = [
        pkg.contents?.bots ? t("dots.lb.shared.bots", { count: pkg.contents.bots }) : "",
        pkg.contents?.skills ? t("dots.lb.shared.skills", { count: pkg.contents.skills }) : "",
        pkg.contents?.presets ? t("dots.lb.shared.presets", { count: pkg.contents.presets }) : "",
      ].filter(Boolean);
      rows.push({
        kind: "org", id: `org:${pkg.packageId}`, name: pkg.name, description: pkg.tagline,
        category: "team", author: pkg.publisher.self ? t("dots.lb.shared.yourOrg") : pkg.publisher.name,
        meta: pkg.installed ? t("dots.lb.shared.installed") : parts.join(" · ") || t("dots.lb.shared.package"), pkg,
      });
    }
    return rows;
  }, [teams, packages]);

  const filteredPresets = useMemo(() => {
    const needle = deferredPresetQuery.trim().toLowerCase();
    if (!needle) return presets;
    return presets.filter((preset) =>
      preset.name.toLowerCase().includes(needle)
      || (preset.description ?? "").toLowerCase().includes(needle)
      || preset.packageName.toLowerCase().includes(needle)
      || preset.skills.some((skill) => skill.name.toLowerCase().includes(needle)));
  }, [presets, deferredPresetQuery]);

  const filteredShared = useMemo(() => {
    const needle = deferredSharedQuery.trim().toLowerCase();
    if (!needle) return sharedEntries;
    return sharedEntries.filter((entry) =>
      entry.name.toLowerCase().includes(needle)
      || entry.description.toLowerCase().includes(needle)
      || entry.author.toLowerCase().includes(needle));
  }, [sharedEntries, deferredSharedQuery]);

  const actOnShared = async (entry: SharedEntry) => {
    if (entry.kind === "team") {
      dispatch({ type: "showTeamMap" });
      return;
    }
    if (sharedBusy) return;
    setSharedBusy(entry.id);
    setSharedError("");
    try {
      // SAFETY: this endpoint is owned by the app and returns the added records.
      const response = (await api("/api/org-library/add", {
        method: "POST",
        body: JSON.stringify({ packageId: entry.pkg.packageId }),
      })) as { alreadyAdded?: boolean; bots?: BotRecord[]; groups?: Group[]; routines?: Routine[] };
      for (const bot of response.bots ?? []) dispatch({ type: "botAdded", bot });
      for (const group of response.groups ?? []) dispatch({ type: "groupPatched", group });
      for (const routine of response.routines ?? []) dispatch({ type: "routinePatched", routine });
      const first = response.bots?.find((bot) => !bot.hidden);
      if (first) dispatch({ type: "select", id: first.id });
      else setSharedDone((current) => new Set(current).add(entry.id));
      loadShared();
    } catch (failure) {
      setSharedError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setSharedBusy(null);
    }
  };

  const openMarketplace = () => dispatch({ type: "showSurface", surface: "marketplace" });

  return (
    <div className="dots-lb dots-library relative flex h-full min-h-0 flex-col">
      <div className="dlb-scroll min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-6 py-6">
          <header className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <h1 className="text-xl font-semibold tracking-tight">{t("dots.lb.title")}</h1>
              <p className="mt-1 max-w-xl text-[13px] text-[#8b96b8]">{t("dots.lb.subtitle")}</p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <div className="dlb-tabs" role="tablist" aria-label={t("dots.lb.title")}>
                {(["automations", "templates", "shared"] as const).map((entry) => (
                  <button key={entry} type="button" role="tab" aria-selected={tab === entry} className="dlb-tab" onClick={() => setTab(entry)}>
                    {t(`dots.lb.tab.${entry}` as const)}
                  </button>
                ))}
              </div>
              <button type="button" className="dlb-btn" onClick={openMarketplace}>
                <Sparkles size={13} aria-hidden="true" />{t("dots.lb.openMarketplace")}
              </button>
            </div>
          </header>

          {tab === "automations" && (
            <AutomationGallery />
          )}

          {tab === "templates" && (
            <section className="flex flex-col gap-4" aria-label={t("dots.lb.tab.templates")}>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-full border border-[#1c2740] bg-[#0d1220] px-3.5 focus-within:border-[#007cf7] sm:max-w-xs">
                  <Search size={15} className="shrink-0 text-[#8b96b8]" aria-hidden="true" />
                  <input
                    value={presetQuery}
                    onChange={(event) => setPresetQuery(event.target.value)}
                    placeholder={t("dots.lb.search.placeholder")}
                    aria-label={t("dots.lb.search.label")}
                    className="min-w-0 flex-1 bg-transparent text-[14px] text-[#e8ecf8] placeholder:text-[#8b96b8] focus:outline-none"
                  />
                  {presetQuery && (
                    <button type="button" onClick={() => setPresetQuery("")} className="rounded p-0.5 text-[#8b96b8] hover:text-[#e8ecf8]" aria-label={t("common.close")}>
                      <X size={14} aria-hidden="true" />
                    </button>
                  )}
                </label>
                <span className="text-[12px] text-[#8b96b8]">{t("dots.lb.templates.count", { count: filteredPresets.length })}</span>
              </div>
              {presetError && <p role="alert" className="rounded-lg bg-[#f87171]/10 px-3 py-2 text-[12px] text-[#f87171]">{presetError}</p>}
              {presetsLoading ? (
                <div className="flex items-center justify-center py-16 text-[#8b96b8]"><Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" /></div>
              ) : filteredPresets.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#1c2740] bg-[#0d1220] px-6 py-16 text-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#1c2740] bg-[#111a2e]"><Bot className="h-6 w-6 text-[#007cf7]" strokeWidth={1.5} /></span>
                  <p className="text-base font-medium">{t("dots.lb.templates.empty.title")}</p>
                  <p className="max-w-sm text-sm text-[#8b96b8]">{t("dots.lb.templates.empty.body")}</p>
                </div>
              ) : (
                <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {filteredPresets.map((preset) => (
                    <li key={preset.id}><PresetCard preset={preset} busy={presetBusy === preset.id} done={presetDone.has(preset.id)} onUse={(entry) => void usePreset(entry)} /></li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {tab === "shared" && (
            <section className="flex flex-col gap-4" aria-label={t("dots.lb.tab.shared")}>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-full border border-[#1c2740] bg-[#0d1220] px-3.5 focus-within:border-[#007cf7] sm:max-w-xs">
                  <Search size={15} className="shrink-0 text-[#8b96b8]" aria-hidden="true" />
                  <input
                    value={sharedQuery}
                    onChange={(event) => setSharedQuery(event.target.value)}
                    placeholder={t("dots.lb.search.placeholder")}
                    aria-label={t("dots.lb.search.label")}
                    className="min-w-0 flex-1 bg-transparent text-[14px] text-[#e8ecf8] placeholder:text-[#8b96b8] focus:outline-none"
                  />
                  {sharedQuery && (
                    <button type="button" onClick={() => setSharedQuery("")} className="rounded p-0.5 text-[#8b96b8] hover:text-[#e8ecf8]" aria-label={t("common.close")}>
                      <X size={14} aria-hidden="true" />
                    </button>
                  )}
                </label>
                <span className="text-[12px] text-[#8b96b8]">{t("dots.lb.shared.count", { count: filteredShared.length })}</span>
              </div>
              {sharedError && <p role="alert" className="rounded-lg bg-[#f87171]/10 px-3 py-2 text-[12px] text-[#f87171]">{sharedError}</p>}
              {sharedLoading ? (
                <div className="flex items-center justify-center py-16 text-[#8b96b8]"><Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" /></div>
              ) : filteredShared.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#1c2740] bg-[#0d1220] px-6 py-16 text-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#1c2740] bg-[#111a2e]"><Library className="h-6 w-6 text-[#007cf7]" strokeWidth={1.5} /></span>
                  <p className="text-base font-medium">{t("dots.lb.shared.empty.title")}</p>
                  <p className="max-w-sm text-sm text-[#8b96b8]">{t("dots.lb.shared.empty.body")}</p>
                  <button type="button" className="dlb-btn dlb-btn-primary mt-2" onClick={() => dispatch({ type: "showTeamMap" })}>
                    <Workflow size={13} aria-hidden="true" />{t("dots.lb.shared.browseTeams")}
                  </button>
                </div>
              ) : (
                <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {filteredShared.map((entry) => (
                    <li key={entry.id}>
                      <SharedCard
                        entry={entry}
                        busy={sharedBusy === entry.id}
                        done={entry.kind === "org" ? Boolean(entry.pkg.installed) || sharedDone.has(entry.id) : false}
                        onAction={(selected) => void actOnShared(selected)}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
