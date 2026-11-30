import { useEffect, useMemo, useState } from "react";
import { Plus, Workflow as WorkflowIcon } from "lucide-react";

import { AppEventEditor } from "@/components/automations/AppEventEditor";
import { AutomationPanel } from "@/components/automations/AutomationPanel";
import { useAllAutomationActions } from "@/components/automations/app-actions";
import { NewAutomation, type SetUpKind } from "@/components/automations/NewAutomation";
import { RoutineEditor } from "@/components/RoutineCalendarPage";
import { WebhookEditor } from "@/components/WebhookTrigger";
import { t } from "@/lib/i18n";
import { useAppTriggers } from "@/lib/app-triggers";
import { automationsFrom, automationSentence, orderAutomations } from "@/lib/automations";
import { saveWebhookCredential, webhookCredentialStore } from "@/lib/webhook-credentials";
import { useStore } from "@/state/store";
import { WorkflowDiagram } from "./WorkflowDiagram";
import { WorkflowList } from "./WorkflowList";
import { WorkflowRuns } from "./WorkflowRuns";
import "./dots-workflows.css";

/** "Fluxos de Trabalho" on the dots surface: every automation — a schedule, an
 * app event, another app's call — as a workflow rail, a node diagram of the
 * selected one and its run history, with the shared Automations panel as the
 * detail drawer. All data is the live routines/webhooks/app-triggers state the
 * shell already holds; nothing here invents an endpoint. */
export function WorkflowsPage() {
  const { state } = useStore();
  const actions = useAllAutomationActions();
  const appTriggers = useAppTriggers();
  const routinesOnly = window.ogb?.remoteClient?.active === true;
  const visibleBots = useMemo(() => state.bots.filter((bot) => !bot.hidden), [state.bots]);
  const botName = (botId: string) => state.bots.find((bot) => bot.id === botId)?.name ?? t("routines.unavailableBot");

  const automations = useMemo(
    () => orderAutomations(automationsFrom({
      routines: state.routines,
      webhooks: routinesOnly ? [] : state.webhooks,
      appTriggers: appTriggers.triggers,
      runs: state.routineRuns,
      bots: state.bots,
    })),
    [state.routines, state.webhooks, appTriggers.triggers, state.routineRuns, state.bots, routinesOnly],
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  // The detail drawer is open for one workflow at a time; closing it does not
  // move the diagram selection, and picking another row reopens it.
  const [panelId, setPanelId] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [editing, setEditing] = useState<{ kind: SetUpKind; id?: string; botId?: string } | null>(null);

  // Keep a valid selection: the first workflow until the person picks one, and
  // the next one when the selected workflow is deleted.
  useEffect(() => {
    setSelectedId((current) => (current && automations.some((automation) => automation.id === current) ? current : automations[0]?.id ?? null));
  }, [automations]);

  useEffect(() => { setPanelId(selectedId); }, [selectedId]);

  const selected = automations.find((automation) => automation.id === selectedId) ?? null;
  const routine = selected?.kind === "schedule" ? state.routines.find((candidate) => candidate.id === selected.id) : undefined;
  const bot = selected ? state.bots.find((candidate) => candidate.id === selected.botId) : undefined;
  const sentence = selected ? automationSentence(selected, botName(selected.botId)) : "";
  const togglingId = actions.busy?.startsWith("toggle:") ? actions.busy.slice("toggle:".length) : null;

  const editRoutine = editing?.kind === "schedule" ? state.routines.find((candidate) => candidate.id === editing.id) : undefined;
  const editWebhook = editing?.kind === "webhook" ? state.webhooks.find((webhook) => webhook.id === editing.id) : undefined;
  const editApp = editing?.kind === "app" ? appTriggers.triggers.find((trigger) => trigger.id === editing.id) : undefined;

  const loading = state.routinesLoadState === "loading" || !state.hydrated;
  const empty = !loading && automations.length === 0;

  return (
    <main className="dots-wf flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-app text-ink animate-workspace-in">
      <header className="flex shrink-0 items-center gap-3 border-b border-hairline/50 px-5 py-4 md:px-8">
        <span className="flex size-9 items-center justify-center rounded-xl bg-accent/15 text-accent">
          <WorkflowIcon size={17} />
        </span>
        <div className="min-w-0">
          <h1 className="text-[17px] font-semibold tracking-tight">{t("dots.wf.title")}</h1>
          <p className="truncate text-[12px] text-ink-secondary">{t("dots.wf.subtitle")}</p>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <span className="hidden rounded-full border border-hairline/60 px-2.5 py-0.5 text-[11px] text-ink-secondary sm:block">{automations.length}</span>
          <button
            type="button"
            onClick={() => setNewOpen(true)}
            className="flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-[13px] font-semibold text-accent-ink transition hover:brightness-110"
          >
            <Plus size={15} aria-hidden="true" />
            {t("dots.wf.new")}
          </button>
        </div>
      </header>

      {empty ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
          <span className="flex size-14 items-center justify-center rounded-2xl border border-hairline/60 bg-card text-ink-secondary">
            <WorkflowIcon size={24} strokeWidth={1.5} />
          </span>
          <p className="text-[15px] font-medium">{t("dots.wf.empty.title")}</p>
          <p className="max-w-sm text-[13px] leading-relaxed text-ink-secondary">{t("dots.wf.empty.body")}</p>
          <button
            type="button"
            onClick={() => setNewOpen(true)}
            className="mt-2 flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2.5 text-[13px] font-semibold text-accent-ink transition hover:brightness-110"
          >
            <Plus size={15} aria-hidden="true" />
            {t("dots.wf.empty.cta")}
          </button>
        </div>
      ) : (
        <div className="relative flex min-h-0 flex-1 flex-col md:flex-row">
          <aside className="dwf-scroll w-full shrink-0 overflow-y-auto border-b border-hairline/50 p-3 md:w-[300px] md:border-b-0 md:border-r">
            {loading ? <p className="px-2 py-3 text-[12.5px] text-ink-secondary">{t("dots.wf.loading")}</p> : (
              <WorkflowList
                automations={automations}
                selectedId={selectedId}
                botName={botName}
                onSelect={setSelectedId}
                onToggle={(automation) => void actions.toggle(automation)}
                togglingId={togglingId}
              />
            )}
          </aside>

          <div className="dwf-scroll min-h-0 min-w-0 flex-1 overflow-y-auto">
            {selected ? (
              <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 p-5 md:p-8">
                <section className="dwf-diagram-wrap rounded-2xl border border-hairline/50 bg-card p-5">
                  <div className="mb-4 flex items-center gap-2">
                    <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold">
                      {selected.name.trim() || sentence}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setEditing({ kind: selected.kind, id: selected.id })}
                      className="shrink-0 rounded-lg border border-hairline/60 px-2.5 py-1 text-[12px] font-medium text-ink-secondary transition hover:bg-raised hover:text-ink"
                    >
                      {t("automations.edit")}
                    </button>
                  </div>
                  <WorkflowDiagram automation={selected} {...(routine ? { routine } : {})} {...(bot ? { bot } : {})} />
                </section>

                <WorkflowRuns automation={selected} onOpenRun={(run) => actions.openRun(selected, run)} />

                {actions.error && actions.errorFor?.endsWith(`:${selected.id}`) ? (
                  <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-[12px] text-danger">{actions.error}</p>
                ) : null}
              </div>
            ) : null}
          </div>

          {selected && panelId === selected.id ? (
            <div className="absolute inset-y-0 right-0 z-30 flex shadow-2xl lg:static lg:shadow-none">
              <AutomationPanel
                key={selected.id}
                automation={selected}
                sentence={sentence}
                onClose={() => setPanelId(null)}
                onEdit={() => setEditing({ kind: selected.kind, id: selected.id })}
                onDeleted={() => setSelectedId(null)}
              />
            </div>
          ) : null}
        </div>
      )}

      {newOpen && (
        <NewAutomation
          onClose={() => setNewOpen(false)}
          onSetUpYourself={(kind, botId) => { setNewOpen(false); setEditing({ kind, botId }); }}
        />
      )}
      {editing?.kind === "schedule" && (editRoutine || !editing.id) && (
        <RoutineEditor routine={editRoutine} bots={visibleBots} initialBotId={editing.botId} plain onClose={() => setEditing(null)} />
      )}
      {editing?.kind === "webhook" && (editWebhook || !editing.id) && (
        <WebhookEditor webhook={editWebhook} bots={visibleBots} initialBotId={editing.botId} onClose={() => setEditing(null)} onCredential={(credential, id) => { saveWebhookCredential(webhookCredentialStore(), id, credential); setSelectedId(id); }} />
      )}
      {editing?.kind === "app" && (editApp || !editing.id) && (
        <AppEventEditor trigger={editApp} bots={visibleBots} initialBotId={editing.botId} onClose={() => setEditing(null)} onSaved={(trigger) => setSelectedId(trigger.id)} />
      )}
    </main>
  );
}
