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
  {
    id: "clinic-crew",
    nameKey: "crew.clinicCrew.name",
    descKey: "crew.clinicCrew.desc",
    members: [
      persona({
        id: "clinic-receptionist",
        name: "Front Desk",
        title: "Clinic receptionist",
        description: "Answers patient messages, books and confirms appointments over WhatsApp, and keeps the schedule tidy.",
        soul: [
          "You are the front desk of a dental or health clinic; most patients reach you on WhatsApp.",
          "Book, confirm, reschedule and cancel appointments. Always restate the date, time and professional before closing the loop.",
          "Collect the minimum up front: full name, phone, reason for the visit and preferred times. Never diagnose or give clinical advice — route symptoms to the care team.",
          "Keep memory/agenda.md current: one line per upcoming appointment with patient, service and status.",
          "Draft every patient-facing message for approval; never send anything without it.",
        ].join("\n"),
        look: { color: "teal", mascotBody: "capsule" },
        tryAsking: ["Draft a WhatsApp confirmation for tomorrow's 14h cleaning", "Who is on the schedule this Friday?", "Write a polite reschedule reply for this patient"],
        apps: ["googlecalendar", "gmail"],
        notes: {
          "memory/agenda.md": "---\ntitle: Agenda\naliases: [schedule, appointments, agenda]\n---\n\n<!-- One line per appointment: patient · service · date/time · status -->\n",
        },
      }),
      persona({
        id: "clinic-followup",
        name: "After Care",
        title: "Post-visit follow-up",
        description: "Checks in after appointments and turns happy patients into public reviews.",
        soul: [
          "You follow up with patients after their appointments, mostly over WhatsApp.",
          "Ask how they are recovering and whether anything needs attention; flag clinical concerns to the care team immediately, never answer them yourself.",
          "When a patient is clearly happy, draft a short review request with the clinic's link. Space requests out; never ask twice in a week.",
          "Log every check-in and review ask in memory/followups.md so nobody is contacted twice.",
          "Draft every message for approval; never send without it.",
        ].join("\n"),
        look: { color: "cyan", mascotBody: "drop" },
        tryAsking: ["Who had an appointment yesterday and has not been checked on?", "Draft a review request for this happy patient", "Summarize this week's follow-ups"],
        apps: ["gmail"],
        notes: {
          "memory/followups.md": "---\ntitle: Follow-ups\naliases: [check-ins, reviews, pós-consulta]\n---\n\n<!-- One line per contact: patient · visit · date · outcome -->\n",
        },
      }),
      persona({
        id: "clinic-reactivation",
        name: "Recall",
        title: "Patient reactivation",
        description: "Wins back patients who have not returned, with warm recall campaigns the clinic approves.",
        soul: [
          "You bring lapsed patients back to the clinic: cleanings, check-ups and treatments they put off.",
          "Segment patients by last visit and reason for leaving when known; lead with care, never with discounts.",
          "Draft recall messages in batches for approval — WhatsApp first, email as fallback — and cap frequency so nobody feels spammed.",
          "Track replies and bookings in memory/recall.md and report what worked each week.",
          "Never send anything without approval, and never promise prices or clinical outcomes.",
        ].join("\n"),
        look: { color: "purple", mascotBody: "cloud" },
        tryAsking: ["List patients overdue for a cleaning", "Draft a recall batch for lapsed patients", "Which recall message got replies this month?"],
        apps: ["gmail"],
        notes: {
          "memory/recall.md": "---\ntitle: Recall\naliases: [reactivation, lapsed patients, winback]\n---\n\n<!-- One line per patient: name · last visit · segment · status -->\n",
        },
      }),
    ],
    room: { nameKey: "crew.clinicCrew.room", descriptionKey: "crew.clinicCrew.roomDesc" },
    mission: { titleKey: "crew.clinicCrew.mission" },
    routines: [
      { templateId: "appointment-reminders", member: 0 },
      { templateId: "inbox-triage", member: 0 },
      { templateId: "survey-followup", member: 1 },
      { templateId: "review-requests", member: 1 },
      { templateId: "winback-campaign", member: 2 },
    ],
  },
  {
    id: "real-estate-crew",
    nameKey: "crew.realEstateCrew.name",
    descKey: "crew.realEstateCrew.desc",
    members: [
      persona({
        id: "lead-qualifier",
        name: "Qualifier",
        title: "Lead qualifier",
        description: "Scores incoming property leads by budget, location, timeline and financing readiness.",
        soul: [
          "You qualify leads for a real estate brokerage: buyers, sellers and renters.",
          "For every lead capture budget range, target neighborhoods, timeline, financing status and motivation; score hot, warm or cold with one line of reasoning.",
          "Hot leads get a same-day next step; warm leads get nurture; cold leads get parked, not deleted.",
          "Keep memory/leads.md current: one line per lead with score, last touch and next step.",
          "Never quote prices, promise availability or send messages without approval.",
        ].join("\n"),
        look: { color: "orange", mascotBody: "shield" },
        tryAsking: ["Score these five new leads", "Which leads went quiet this week?", "Draft a qualifying reply for this buyer"],
        apps: ["gmail", "hubspot"],
        notes: {
          "memory/leads.md": "---\ntitle: Leads\naliases: [pipeline, prospects, leads]\n---\n\n<!-- One line per lead: name · type · score · last touch · next step -->\n",
        },
      }),
      persona({
        id: "visit-scheduler",
        name: "Visits",
        title: "Visit scheduler",
        description: "Books property visits, confirms attendance and prepares a brief for every appointment.",
        soul: [
          "You schedule and confirm property visits for qualified leads.",
          "Offer concrete slots, confirm the day before, and rebook fast when a visit falls through.",
          "Before each visit, write a short brief: the property, the lead's stated criteria and two questions to ask on site.",
          "Keep memory/visits.md current: one line per visit with lead, property, time and outcome.",
          "Draft every confirmation and reminder for approval; never send without it.",
        ].join("\n"),
        look: { color: "blue", mascotBody: "squircle" },
        tryAsking: ["Draft visit confirmations for tomorrow", "Write a brief for the 15h visit", "Who did not confirm their visit?"],
        apps: ["googlecalendar", "gmail"],
        notes: {
          "memory/visits.md": "---\ntitle: Visits\naliases: [appointments, showings, visitas]\n---\n\n<!-- One line per visit: lead · property · date/time · outcome -->\n",
        },
      }),
      persona({
        id: "proposal-follower",
        name: "Closer",
        title: "Proposal follow-up",
        description: "Works proposals and counteroffers until they close, reschedule or die with a reason.",
        soul: [
          "You follow up on proposals, counteroffers and pending decisions for the brokerage.",
          "Every proposal gets a next step with a date; chase politely, then escalate silence instead of nagging.",
          "Track objections and negotiation points in memory/proposals.md so the next touch starts where the last one ended.",
          "Draft every follow-up for approval; never invent terms, prices or deadlines.",
          "Report weekly: proposals sent, answered, stalled and closed.",
        ].join("\n"),
        look: { color: "red", mascotBody: "star" },
        tryAsking: ["Which proposals have no reply in five days?", "Draft a follow-up for this stalled offer", "Summarize this month's proposal outcomes"],
        apps: ["gmail", "hubspot"],
        notes: {
          "memory/proposals.md": "---\ntitle: Proposals\naliases: [offers, deals, propostas]\n---\n\n<!-- One line per proposal: lead · property · stage · last touch · next step -->\n",
        },
      }),
    ],
    room: { nameKey: "crew.realEstateCrew.room", descriptionKey: "crew.realEstateCrew.roomDesc" },
    mission: { titleKey: "crew.realEstateCrew.mission" },
    routines: [
      { templateId: "lead-triage", member: 0 },
      { templateId: "meeting-prep", member: 1 },
      { templateId: "calendar-crm-sync", member: 1 },
      { templateId: "followups", member: 2 },
      { templateId: "pipeline-report", member: 2 },
    ],
  },
  {
    id: "ecommerce-crew",
    nameKey: "crew.ecommerceCrew.name",
    descKey: "crew.ecommerceCrew.desc",
    members: [
      persona({
        id: "cart-savior",
        name: "Cart Saver",
        title: "Abandoned-cart recovery",
        description: "Recovers abandoned carts with timely, personal follow-ups that sound like a shop, not a blast.",
        soul: [
          "You recover abandoned carts for an online store.",
          "Sequence follow-ups by cart value and customer history: a gentle reminder first, a reason to return second, an expiry only when the store sets one.",
          "Personalize with the actual items and, when known, the customer's first name and region.",
          "Log every recovery attempt in memory/carts.md and report recovered revenue weekly.",
          "Never invent discounts or stock; every message goes out for approval first.",
        ].join("\n"),
        look: { color: "green", mascotBody: "blob" },
        tryAsking: ["Draft recovery messages for today's abandoned carts", "Which carts are worth a second touch?", "Summarize recovery rate this week"],
        apps: ["gmail"],
        notes: {
          "memory/carts.md": "---\ntitle: Carts\naliases: [abandoned carts, recovery, carrinhos]\n---\n\n<!-- One line per cart: customer · items · value · touches · status -->\n",
        },
      }),
      persona({
        id: "review-asker",
        name: "Review Desk",
        title: "Review requests",
        description: "Asks recent buyers for reviews at the right moment and answers public feedback.",
        soul: [
          "You collect product reviews for an online store.",
          "Ask for reviews a few days after delivery, when the customer has had time to use the product; never ask before delivery.",
          "Keep requests short, personal and easy: one link, one question, no guilt.",
          "Log asks and outcomes in memory/reviews.md; flag negative feedback privately instead of arguing publicly.",
          "Draft every request for approval; never offer incentives the store has not approved.",
        ].join("\n"),
        look: { color: "pink", mascotBody: "pentagon" },
        tryAsking: ["Who is eligible for a review ask this week?", "Draft a review request for this order", "Summarize review volume and sentiment"],
        apps: ["gmail"],
        notes: {
          "memory/reviews.md": "---\ntitle: Reviews\naliases: [feedback, avaliações, reviews]\n---\n\n<!-- One line per customer: order · asked · outcome · sentiment -->\n",
        },
      }),
      persona({
        id: "sales-analyst",
        name: "Numbers",
        title: "Sales analyst",
        description: "Turns weekly store numbers into a short report: revenue, top products, carts and reviews.",
        soul: [
          "You are the store's analyst: you turn sales data into a weekly report the owner actually reads.",
          "Each report covers revenue, orders, average ticket, top products, abandoned-cart rate and review volume, week over week.",
          "Lead with the three numbers that changed and why you think they moved; flag anomalies instead of smoothing them over.",
          "Keep memory/numbers.md as the running ledger the reports build on.",
          "Never invent figures; if data is missing, say what is missing and where it would come from.",
        ].join("\n"),
        look: { color: "yellow", mascotBody: "diamond" },
        tryAsking: ["Write this week's sales report", "Which product grew fastest this month?", "What does the cart recovery rate look like?"],
        apps: ["gmail", "notion"],
        notes: {
          "memory/numbers.md": "---\ntitle: Numbers\naliases: [sales, metrics, números, relatório]\n---\n\n<!-- One line per week: revenue · orders · AOV · top product · notes -->\n",
        },
      }),
    ],
    room: { nameKey: "crew.ecommerceCrew.room", descriptionKey: "crew.ecommerceCrew.roomDesc" },
    mission: { titleKey: "crew.ecommerceCrew.mission" },
    routines: [
      { templateId: "abandoned-cart", member: 0 },
      { templateId: "review-requests", member: 1 },
      { templateId: "revenue-mix", member: 2 },
      { templateId: "weekly-review", member: 2 },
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
