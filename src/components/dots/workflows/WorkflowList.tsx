import { AppWindow, CalendarClock, Webhook } from "lucide-react";

import { StatusMark } from "@/components/automations/parts";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { automationSentence, automationStatus, statusLine, type Automation } from "@/lib/automations";
import { Switch } from "@/components/SettingsPrimitives";

const KIND_ICON = {
  schedule: CalendarClock,
  webhook: Webhook,
  app: AppWindow,
} as const;

export interface WorkflowListProps {
  automations: readonly Automation[];
  selectedId: string | null;
  botName: (botId: string) => string;
  onSelect: (id: string) => void;
  onToggle?: (automation: Automation) => void;
  togglingId?: string | null;
}

/** The workflow rail: every automation as one row — status dot, kind, its
 * sentence and where it stands. Selecting a row drives the diagram and the
 * detail drawer beside it. */
export function WorkflowList({ automations, selectedId, botName, onSelect, onToggle, togglingId }: WorkflowListProps) {
  return (
    <ul aria-label={t("dots.wf.listLabel")} className="flex flex-col gap-1.5">
      {automations.map((automation) => {
        const status = automationStatus(automation);
        const sentence = automationSentence(automation, botName(automation.botId));
        const KindIcon = KIND_ICON[automation.kind];
        const selected = automation.id === selectedId;
        return (
          <li key={automation.id} data-dwf-workflow={automation.id} data-automation-status={status.state}>
            <div
              className={cn(
                "group flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
                selected ? "border-accent/50 bg-accent/[0.08]" : "border-transparent hover:border-hairline/60 hover:bg-white/[0.03]",
              )}
            >
              <button type="button" onClick={() => onSelect(automation.id)} className="flex min-w-0 flex-1 items-start gap-3 text-left">
                <StatusMark status={status} className="mt-[7px]" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <KindIcon size={12} className="shrink-0 text-ink-tertiary" aria-hidden="true" />
                    <span className={cn("truncate text-[13px] font-medium", selected ? "text-ink" : "text-ink-secondary group-hover:text-ink")}>
                      {automation.name.trim() || sentence}
                    </span>
                  </span>
                  <span className="mt-0.5 block truncate text-[12px] text-ink-tertiary">{statusLine(automation)}</span>
                </span>
              </button>
              {onToggle && status.state !== "done" ? (
                <span className="mt-0.5 shrink-0">
                  <Switch
                    checked={automation.enabled}
                    disabled={togglingId === automation.id}
                    aria-label={t("automations.toggle", { name: automation.name })}
                    onClick={() => onToggle(automation)}
                  />
                </span>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
