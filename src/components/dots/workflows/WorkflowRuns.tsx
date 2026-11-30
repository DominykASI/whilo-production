import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";
import { capital, runLine, type Automation } from "@/lib/automations";
import type { RoutineRun, RoutineRunTrigger } from "@/lib/routines";

const TRIGGER_LABEL: Record<RoutineRunTrigger, LocaleKey> = {
  schedule: "dots.wf.trigger.schedule",
  manual: "dots.wf.trigger.manual",
  webhook: "dots.wf.trigger.webhook",
  startup: "dots.wf.trigger.startup",
  api: "dots.wf.trigger.api",
};

const SHOWN = 30;

export interface WorkflowRunsProps {
  automation: Automation;
  onOpenRun?: (run: RoutineRun) => void;
}

/** One workflow's run history, newest first: when, how it fired and what came
 * back — the same lines the Automations panel keeps, unbounded by its five. */
export function WorkflowRuns({ automation, onOpenRun }: WorkflowRunsProps) {
  const runs = automation.runs.slice(0, SHOWN);
  return (
    <section aria-label={t("dots.wf.runs.title")} className="dwf-runs">
      <h3 className="dwf-runs-title">{t("dots.wf.runs.title")}</h3>
      {runs.length === 0 ? (
        <p className="dwf-runs-empty">{t("dots.wf.runs.empty")}</p>
      ) : (
        <ol className="flex flex-col">
          {runs.map((run) => {
            const line = runLine(run);
            const trigger = run.triggerSource ? t(TRIGGER_LABEL[run.triggerSource]) : null;
            const inner = (
              <>
                <span className="dwf-run-when">{line.when}</span>
                {trigger ? <span className="dwf-run-trigger">{capital(trigger)}</span> : null}
                <span className={cn("dwf-run-mark", line.mark === "✓" ? "dwf-ok" : line.mark === "✗" ? "dwf-bad" : "dwf-warn")}>{line.mark}</span>
                <span className="dwf-run-text">{line.text}</span>
              </>
            );
            return (
              <li key={run.id}>
                {run.threadId && onOpenRun ? (
                  <button type="button" onClick={() => onOpenRun(run)} className="dwf-run dwf-run-open" title={t("automations.panel.open")}>
                    {inner}
                  </button>
                ) : (
                  <div className={cn("dwf-run", !run.threadId && "dwf-run-static")}>{inner}</div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
