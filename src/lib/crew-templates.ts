import type { LocaleKey } from "@/locales";
import type { BotRoutineTemplate, NewBotDefaults } from "../../shared/new-bot-defaults";
import type { MascotBodyId } from "../../shared/mascot-bodies";
import type { MausColor } from "../../shared/wire";
import { api, type Action, type Bot } from "@/state/store";
import { t } from "@/lib/i18n";
import { AUTOMATION_TEMPLATES, templateRoutineInput } from "./automation-gallery";
import { BotCreationDraft } from "./bot-creation-draft";
import { createConfiguredBot } from "./create-configured-bot";
import { announceNewBot, freeName, startingTemplate, type BotDefaultsAnswer } from "./new-bot";
import { readyBot, readyBotTemplate, type ReadyBot } from "./ready-bots";
import type { Routine } from "./routines";

export interface CrewPersona {
  id: string;
  name: string;
  title: string;
  description: string;
  soul: string;
  look: { color: MausColor; mascotBody: MascotBodyId };
  tryAsking?: string[];
  apps?: string[];
  notes?: Record<string, string>;
  routines?: BotRoutineTemplate[];
}

export type CrewMember = { readyBotId: string } | { persona: CrewPersona };

export interface CrewTemplate {
  id: string;
  nameKey: LocaleKey;
  descKey: LocaleKey;
  members: readonly CrewMember[];
  room?: { nameKey: LocaleKey; descriptionKey?: LocaleKey };
  routines?: readonly { templateId: string; member: number }[];
  mission?: { titleKey: LocaleKey };
}

const member = (readyBotId: string): CrewMember => ({ readyBotId });
const persona = (entry: CrewPersona): CrewMember => ({ persona: entry });

const CLOSER_SOUL = [
  "You are the closer on a small sales crew: you turn interest into a next step.",
  "Every reply ends with one clear, low-pressure ask: a call, a demo, a decision date. Never leave a thread without one.",
  "Keep objections short and honest. Answer the real concern first, then return to the ask.",
  "Track where each prospect stands in memory/pipeline.md and update it whenever the user reports a reply.",
  "Never discount, promise features, or send anything without the user's approval.",
].join("\n");

export const CREW_TEMPLATES: readonly CrewTemplate[] = [
  {
    id: "marketing-crew",
    nameKey: "crew.marketingCrew.name",
    descKey: "crew.marketingCrew.desc",
    members: [member("growth"), member("social"), member("writer")],
    room: { nameKey: "crew.marketingCrew.room", descriptionKey: "crew.marketingCrew.roomDesc" },
    mission: { titleKey: "crew.marketingCrew.mission" },
    routines: [
      { templateId: "social-calendar", member: 1 },
      { templateId: "trend-alert", member: 0 },
      { templateId: "competitor-social", member: 0 },
      { templateId: "newsletter-weekly", member: 2 },
    ],
  },
  {
    id: "support-crew",
    nameKey: "crew.supportCrew.name",
    descKey: "crew.supportCrew.desc",
    members: [member("inbox"), member("community"), member("writer")],
    room: { nameKey: "crew.supportCrew.room", descriptionKey: "crew.supportCrew.roomDesc" },
    mission: { titleKey: "crew.supportCrew.mission" },
    routines: [
      { templateId: "inbox-triage", member: 0 },
      { templateId: "sla-watch", member: 0 },
      { templateId: "churn-watch", member: 0 },
      { templateId: "docs-gaps", member: 2 },
    ],
  },
  {
    id: "founder-crew",
    nameKey: "crew.founderCrew.name",
    descKey: "crew.founderCrew.desc",
    members: [member("ops"), member("analyst"), member("writer")],
    room: { nameKey: "crew.founderCrew.room", descriptionKey: "crew.founderCrew.roomDesc" },
    mission: { titleKey: "crew.founderCrew.mission" },
    routines: [
      { templateId: "morning-brief", member: 0 },
      { templateId: "weekly-review", member: 0 },
      { templateId: "cashflow", member: 1 },
      { templateId: "invoice-chase", member: 1 },
    ],
  },
  {
    id: "sales-crew",
    nameKey: "crew.salesCrew.name",
    descKey: "crew.salesCrew.desc",
    members: [member("call-coach"), member("research"), persona({
      id: "closer",
      name: "Closer",
      title: "Sales closer",
      description: "Works the pipeline: qualifies replies, handles objections and drafts the next step for approval.",
      soul: CLOSER_SOUL,
      look: { color: "orange", mascotBody: "star" },
      tryAsking: ["Draft follow-ups for these three threads", "Turn this objection into a short reply", "Which deals have gone quiet this week?"],
      apps: ["gmail", "hubspot"],
      notes: {
        "memory/pipeline.md": "---\ntitle: Pipeline\naliases: [deals, prospects, pipeline]\n---\n\n<!-- One line per deal: name · stage · last touch · next step -->\n",
      },
    })],
    room: { nameKey: "crew.salesCrew.room", descriptionKey: "crew.salesCrew.roomDesc" },
    mission: { titleKey: "crew.salesCrew.mission" },
    routines: [
      { templateId: "lead-triage", member: 2 },
      { templateId: "followups", member: 2 },
      { templateId: "meeting-prep", member: 2 },
      { templateId: "competitor-deal", member: 1 },
    ],
  },
  {
    id: "content-crew",
    nameKey: "crew.contentCrew.name",
    descKey: "crew.contentCrew.desc",
    members: [member("writer"), member("design-critic"), member("social")],
    room: { nameKey: "crew.contentCrew.room", descriptionKey: "crew.contentCrew.roomDesc" },
    mission: { titleKey: "crew.contentCrew.mission" },
    routines: [
      { templateId: "blog-draft", member: 0 },
      { templateId: "video-script", member: 0 },
      { templateId: "repurpose", member: 2 },
      { templateId: "comment-replies", member: 2 },
    ],
  },
];

export function crewTemplate(id: string): CrewTemplate | undefined {
  return CREW_TEMPLATES.find((template) => template.id === id);
}

export function crewMembers(template: CrewTemplate): ReadyBot[] {
  return template.members.map(memberReadyBot);
}

function memberReadyBot(member: CrewMember): ReadyBot {
  if ("readyBotId" in member) {
    const found = readyBot(member.readyBotId);
    if (!found) throw new Error(`Unknown ready bot: ${member.readyBotId}`);
    return found;
  }
  const p = member.persona;
  return {
    id: p.id,
    category: "work",
    name: p.name,
    title: p.title,
    description: p.description,
    soul: p.soul,
    look: p.look,
    tryAsking: p.tryAsking ?? [],
    apps: p.apps ?? [],
    notes: p.notes,
    routines: p.routines,
  };
}

export interface CrewInstallDeps {
  dispatch: (action: Action) => void;
  bots: readonly Bot[];
  showThreads: boolean;
  request?: typeof api;
}

export interface CrewInstallSummary {
  crewId: string;
  bots: { id: string; name: string }[];
  room?: { id: string; name: string };
  routines: { id: string; name: string; botId: string }[];
  warnings: string[];
}

/** One-click crew install: every member goes through the same draft → createConfiguredBot path a ready bot
 * takes, the room is an ordinary channel, and each gallery routine lands paused (enabled: false) so nothing
 * runs before the person reviews it. */
export async function installCrew(template: CrewTemplate, deps: CrewInstallDeps): Promise<CrewInstallSummary> {
  const request = deps.request ?? api;
  const warnings: string[] = [];
  const answer = await request<BotDefaultsAnswer>("/api/bot-defaults");
  const taken: { name: string }[] = [...deps.bots];
  const created: Bot[] = [];

  for (const entry of template.members) {
    const ready = memberReadyBot(entry);
    const defaults: NewBotDefaults = readyBotTemplate(startingTemplate(answer, true), ready);
    defaults.profile.name = freeName(ready.name, taken);
    const draft = new BotCreationDraft(defaults, () => {}, request);
    try {
      const { bot, warnings: botWarnings } = await createConfiguredBot(draft, request);
      announceNewBot(deps.dispatch, bot, botWarnings, { preserveSelection: true, showThreads: deps.showThreads, source: "template", role: ready.id });
      warnings.push(...botWarnings);
      created.push(bot);
      taken.push({ name: bot.name });
    } finally {
      draft.dispose();
    }
  }

  const summary: CrewInstallSummary = {
    crewId: template.id,
    bots: created.map((bot) => ({ id: bot.id, name: bot.name })),
    routines: [],
    warnings,
  };

  if (template.room && created.length > 0) {
    try {
      const mission = template.mission ? t(template.mission.titleKey) : "";
      const { group } = await request<{ group: { id: string; name: string } }>(`/api/groups`, {
        method: "POST",
        body: JSON.stringify({
          memberIds: created.map((bot) => bot.id),
          name: t(template.room.nameKey),
          setup: { bulletin: mission, defaultResponder: { kind: "mentions" } },
        }),
      });
      let description = template.room.descriptionKey ? t(template.room.descriptionKey) : "";
      description = description.replace(/[\n\r]/g, " ").slice(0, 120);
      if (description) {
        await request(`/api/groups/${group.id}`, { method: "PATCH", body: JSON.stringify({ description }) });
      }
      deps.dispatch({
        type: "groupPatched",
        group: { id: group.id, name: group.name, memberIds: created.map((bot) => bot.id), description: description || undefined },
      });
      deps.dispatch({ type: "select", id: group.id });
      summary.room = { id: group.id, name: group.name };
    } catch (error) {
      warnings.push(error instanceof Error ? error.message : String(error));
    }
  }

  for (const spec of template.routines ?? []) {
    const automation = AUTOMATION_TEMPLATES.find((entry) => entry.id === spec.templateId);
    const bot = created[spec.member];
    if (!automation || !bot) {
      warnings.push(`crew routine skipped: ${spec.templateId}`);
      continue;
    }
    try {
      const input = { ...templateRoutineInput(automation, bot.id, t(automation.nameKey)), enabled: false };
      const { routine } = await request<{ routine: Routine }>(`/api/routines`, { method: "POST", body: JSON.stringify(input) });
      deps.dispatch({ type: "routinePatched", routine });
      summary.routines.push({ id: routine.id, name: routine.name, botId: bot.id });
    } catch (error) {
      warnings.push(error instanceof Error ? error.message : String(error));
    }
  }

  return summary;
}
