// The Automation Gallery: a browsable catalog of ready-made automations. "Use this" creates a real
// routine through POST /api/routines — the same call the calendar editor makes — so every card
// becomes a working automation, not a promise.
import { useMemo, useState } from "react";
import { ArrowRight, Check, Plug, Search, X, Zap } from "lucide-react";

import {
  AUTOMATION_GALLERY_CATEGORIES,
  AUTOMATION_TEMPLATES,
  automationTemplates,
  templateRoutineInput,
  templateSchedule,
  type AutomationGalleryCategory,
  type AutomationTemplate,
} from "@/lib/automation-gallery";
import { capital, plainWhen } from "@/lib/automations";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { Routine } from "@/lib/routines";
import { api, useStore } from "@/state/store";
import { Select } from "../Select";
import { defaultBot } from "./NewAutomation";

const PILL = "flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors";
const PILL_TONE = (on: boolean) => (on ? "bg-ink text-app" : "bg-control/70 text-ink-secondary hover:bg-raised-hover hover:text-ink");

function categoryKey(category: AutomationGalleryCategory) {
  return `ag.cat.${category}` as const;
}

/** Everything a person might type: the localized name and description, plus ids and connector names. */
function searchableText(template: AutomationTemplate): string {
  return [t(template.nameKey), t(template.descKey), template.id, template.category, ...template.connectors].join(" ").toLowerCase();
}

export function AutomationGallery() {
  const { state, dispatch } = useStore();
  const bots = state.bots.filter((bot) => !bot.hidden);
  const [botId, setBotId] = useState(() => defaultBot(bots, state.selectedId)?.id ?? "");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<AutomationGalleryCategory | "all">("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());

  const bot = bots.find((candidate) => candidate.id === botId) ?? defaultBot(bots, state.selectedId);
  // A routine with the same prompt already exists: the card reads Added instead of offering a duplicate.
  const existingPrompts = useMemo(() => new Set(state.routines.map((routine) => routine.prompt)), [state.routines]);

  const counts = useMemo(() => {
    const map = new Map<AutomationGalleryCategory | "all", number>();
    map.set("all", AUTOMATION_TEMPLATES.length);
    for (const entry of AUTOMATION_GALLERY_CATEGORIES) map.set(entry, automationTemplates(entry).length);
    return map;
  }, []);

  const listed = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return automationTemplates(category === "all" ? undefined : category)
      .filter((template) => !needle || searchableText(template).includes(needle));
  }, [query, category]);

  const isAdded = (template: AutomationTemplate) => added.has(template.id) || existingPrompts.has(template.prompt);

  const useThis = async (template: AutomationTemplate) => {
    if (!bot || busy) return;
    setBusy(template.id);
    setError("");
    try {
      const response = await api<{ routine: Routine }>("/api/routines", {
        method: "POST",
        body: JSON.stringify(templateRoutineInput(template, bot.id, t(template.nameKey))),
      });
      dispatch({ type: "routinePatched", routine: response.routine });
      setAdded((current) => new Set(current).add(template.id));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(null);
    }
  };

  const suggestions = useMemo(() => AUTOMATION_TEMPLATES.slice(0, 3), []);

  return (
    <section aria-label={t("ag.title")} className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-[16px] font-semibold text-ink"><Zap size={17} className="text-accent" aria-hidden="true" />{t("ag.title")}</h2>
          <p className="mt-1 text-[13px] text-ink-secondary">{t("ag.subtitle", { count: AUTOMATION_TEMPLATES.length })}</p>
        </div>
        {bots.length > 0 && (
          <label className="flex items-center gap-2 text-[13px] text-ink-secondary">
            {t("ag.runsAs")}
            <Select size="sm" value={bot?.id ?? ""} onChange={(event) => setBotId(event.target.value)} aria-label={t("ag.runsAs")} className="max-w-[200px]">
              {bots.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
            </Select>
          </label>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <label className="flex h-10 max-w-md items-center gap-2.5 rounded-full bg-control/70 px-3.5 focus-within:ring-1 focus-within:ring-accent">
          <Search size={15} className="shrink-0 text-ink-secondary" aria-hidden="true" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("ag.search.placeholder")}
            aria-label={t("ag.search.label")}
            className="min-w-0 flex-1 bg-transparent text-[14px] text-ink placeholder:text-ink-secondary focus:outline-none"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} className="cursor-pointer rounded p-0.5 text-ink-tertiary hover:text-ink" aria-label={t("common.close")}>
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </label>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("ag.filter.label")}>
          <button type="button" onClick={() => setCategory("all")} className={cn(PILL, PILL_TONE(category === "all"))}>
            {t("ag.all")} <span className="text-[11px] opacity-70">{counts.get("all")}</span>
          </button>
          {AUTOMATION_GALLERY_CATEGORIES.map((entry) => (
            <button key={entry} type="button" onClick={() => setCategory(entry)} className={cn(PILL, PILL_TONE(category === entry))}>
              {t(categoryKey(entry))} <span className="text-[11px] opacity-70">{counts.get(entry)}</span>
            </button>
          ))}
        </div>
      </div>

      {bots.length === 0 ? (
        <p className="rounded-xl border border-hairline/50 bg-card px-4 py-6 text-center text-[13px] text-ink-secondary">{t("ag.needsBot")}</p>
      ) : listed.length === 0 ? (
        <div className="rounded-2xl border border-hairline/40 bg-card px-6 py-12 text-center">
          <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-2xl bg-accent/10 text-accent"><Search size={20} /></div>
          <h3 className="text-[15px] font-semibold text-ink">{t("ag.empty.title")}</h3>
          <p className="mx-auto mt-1 max-w-sm text-[13px] text-ink-secondary">{t("ag.empty.body")}</p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <span className="text-[12px] text-ink-tertiary">{t("ag.suggest")}</span>
            {suggestions.map((template) => (
              <button key={template.id} type="button" onClick={() => setQuery(t(template.nameKey))} className={cn(PILL, PILL_TONE(false))}>
                {t(template.nameKey)}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2" aria-label={t("ag.title")}>
          {listed.map((template) => {
            const addedAlready = isAdded(template);
            const pending = busy === template.id;
            return (
              <li key={template.id} data-automation-template={template.id} className="flex flex-col gap-3 rounded-2xl border border-hairline/40 bg-card p-4">
                <div className="min-w-0">
                  <h3 className="truncate text-[14px] font-semibold text-ink">{t(template.nameKey)}</h3>
                  <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-ink-secondary">{t(template.descKey)}</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-control/70 px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                    <Plug size={10} aria-hidden="true" />{capital(plainWhen(templateSchedule(template)))}
                  </span>
                  {template.connectors.map((connector) => (
                    <span key={connector} className="rounded-full border border-hairline/50 px-2 py-0.5 text-[11px] text-ink-tertiary">{connector}</span>
                  ))}
                </div>
                <div className="mt-auto flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!bot || pending || addedAlready}
                    onClick={() => void useThis(template)}
                    className={cn(
                      "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors",
                      addedAlready
                        ? "bg-success/10 text-success"
                        : "bg-accent text-accent-ink hover:brightness-110 disabled:opacity-40",
                    )}
                  >
                    {addedAlready ? <Check size={13} aria-hidden="true" /> : null}
                    {addedAlready ? t("ag.added") : pending ? t("ag.adding") : t("ag.use")}
                  </button>
                  {added.size > 0 && (
                    <button type="button" onClick={() => dispatch({ type: "showRoutines" })} className="flex items-center gap-1 text-[12px] text-accent-text hover:underline">
                      {t("ag.openAutomations")}<ArrowRight size={11} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {error && <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-[12px] text-danger">{error}</p>}
    </section>
  );
}
