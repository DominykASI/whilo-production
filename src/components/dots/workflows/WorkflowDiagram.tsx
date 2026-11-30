import { AppWindow, CalendarClock, Filter, Send, Webhook, Zap } from "lucide-react";
import type { ReactNode } from "react";

import { BotAvatar } from "@/components/Avatar";
import { t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";
import { appWhen } from "@/lib/app-automations";
import { doesPhrase, plainWhen, sourcePhrase, type Automation } from "@/lib/automations";
import type { Routine } from "@/lib/routines";
import type { Bot } from "@/state/store";

export interface WorkflowDiagramProps {
  automation: Automation;
  /** The schedule routine behind a "schedule" automation; carries checks and delivery the flat view drops. */
  routine?: Routine;
  bot?: Bot;
}

interface DiagramNode {
  id: string;
  icon: ReactNode;
  kind: string;
  title: string;
  detail?: string;
}

const KIND_ICON = {
  schedule: CalendarClock,
  webhook: Webhook,
  app: AppWindow,
} as const;

const CHECK_LABEL: Record<string, LocaleKey> = {
  calendar: "dots.wf.check.calendar",
  mail: "dots.wf.check.mail",
  runs: "dots.wf.check.runs",
};

function triggerDetail(automation: Automation): string {
  if (automation.kind === "schedule" && automation.schedule) return plainWhen(automation.schedule);
  if (automation.kind === "app" && automation.appTrigger) return appWhen(automation.appTrigger);
  return sourcePhrase(automation.name);
}

/** The workflow as a node graph: what fires it, what it checks first, who does
 * the work and where the result lands. Pure render — the same facts the
 * Automations panel describes in sentences. */
export function WorkflowDiagram({ automation, routine, bot }: WorkflowDiagramProps) {
  const nodes: DiagramNode[] = [];

  const KindIcon = KIND_ICON[automation.kind];
  nodes.push({
    id: "trigger",
    icon: <KindIcon size={15} />,
    kind: t(`dots.wf.kind.${automation.kind}` as LocaleKey),
    title: t("dots.wf.node.trigger"),
    detail: triggerDetail(automation),
  });

  const checks = routine?.checks ?? [];
  if (checks.length > 0) {
    nodes.push({
      id: "checks",
      icon: <Filter size={15} />,
      kind: t("dots.wf.node.checks"),
      title: checks.map((check) => t(CHECK_LABEL[check] ?? "dots.wf.check.runs")).join(" · "),
    });
  }

  nodes.push({
    id: "agent",
    icon: bot ? <BotAvatar bot={bot} size={22} /> : <Zap size={15} />,
    kind: t("dots.wf.node.agent"),
    title: bot?.name ?? t("routines.unavailableBot"),
    detail: doesPhrase(automation.instructions),
  });

  nodes.push({
    id: "output",
    icon: <Send size={15} />,
    kind: t("dots.wf.node.output"),
    title: routine?.deliver === "brief" ? t("dots.wf.output.brief") : t("dots.wf.output.chat"),
  });

  return (
    <ol aria-label={t("dots.wf.diagramLabel")} className="dwf-diagram flex flex-col lg:flex-row lg:items-stretch">
      {nodes.map((node, index) => (
        <li key={node.id} className="dwf-step flex items-stretch lg:flex-col">
          <div className="dwf-node" data-dwf-node={node.id}>
            <span className="dwf-node-icon">{node.icon}</span>
            <span className="min-w-0">
              <span className="dwf-node-kind">{node.kind}</span>
              <span className="dwf-node-title">{node.title}</span>
              {node.detail ? <span className="dwf-node-detail">{node.detail}</span> : null}
            </span>
          </div>
          {index < nodes.length - 1 ? <span className="dwf-connector dwf-connector-after" aria-hidden="true" /> : null}
        </li>
      ))}
    </ol>
  );
}
