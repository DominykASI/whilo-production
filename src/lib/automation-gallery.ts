// The Automation Gallery's catalog: ready-made automations a person can turn on in one click.
// There is no bundled workflow catalog in the app — the routines API (POST /api/routines) is the
// real "Use this" path, so every entry here resolves to a RoutineInput the server already accepts.
// Copy lives in the locale files under `ag.item.*`; prompts are instructions for the bot and stay
// in English, the way routine prompts are written everywhere else.
import type { LocaleKey } from "@/locales";
import type { RoutineInput, RoutineSchedule, RoutineScheduleInput } from "@/lib/routines";

export type AutomationGalleryCategory =
  | "marketing"
  | "sales"
  | "support"
  | "operations"
  | "finance"
  | "content"
  | "personal";

export const AUTOMATION_GALLERY_CATEGORIES: readonly AutomationGalleryCategory[] = [
  "marketing",
  "sales",
  "support",
  "operations",
  "finance",
  "content",
  "personal",
];

/** Weekday numbers follow the routines wire shape: Sunday = 0. Omitted means every day. */
export type GallerySchedule =
  | { kind: "daily"; time: string; weekdays?: readonly number[] }
  | { kind: "interval"; everyMinutes: number; weekdays?: readonly number[] };

export interface AutomationTemplate {
  id: string;
  category: AutomationGalleryCategory;
  nameKey: LocaleKey;
  descKey: LocaleKey;
  /** Apps the routine leans on, shown as chips; informational, not a hard requirement. */
  connectors: readonly string[];
  /** What each run asks the bot to do. */
  prompt: string;
  schedule: GallerySchedule;
}

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6] as const;
const WEEKDAYS = [1, 2, 3, 4, 5] as const;

const daily = (time: string, weekdays?: readonly number[]): GallerySchedule => ({ kind: "daily", time, weekdays });
const every = (everyMinutes: number, weekdays?: readonly number[]): GallerySchedule => ({ kind: "interval", everyMinutes, weekdays });

export const AUTOMATION_TEMPLATES: readonly AutomationTemplate[] = [
  // ---- Marketing ----
  {
    id: "social-daily", category: "marketing",
    nameKey: "ag.item.socialDaily.name", descKey: "ag.item.socialDaily.desc",
    connectors: ["Instagram", "Facebook"],
    prompt: "Draft today's post for Instagram and Facebook in my brand's voice, based on what happened in my niche over the last day. Save it as a draft and tell me it's ready — do not publish anything.",
    schedule: daily("09:00", WEEKDAYS),
  },
  {
    id: "newsletter-weekly", category: "marketing",
    nameKey: "ag.item.newsletterWeekly.name", descKey: "ag.item.newsletterWeekly.desc",
    connectors: ["Gmail", "Notion"],
    prompt: "Collect this week's updates — shipped features, wins and lessons — and draft the next newsletter issue. Leave it in drafts for my review with a suggested subject line.",
    schedule: daily("10:00", [5]),
  },
  {
    id: "ads-report", category: "marketing",
    nameKey: "ag.item.adsReport.name", descKey: "ag.item.adsReport.desc",
    connectors: ["Meta Ads", "Google Ads"],
    prompt: "Pull last week's ad spend and results across my ad accounts. Summarize what to scale, what to cut, and the three changes worth testing next week.",
    schedule: daily("08:00", [1]),
  },
  {
    id: "seo-watch", category: "marketing",
    nameKey: "ag.item.seoWatch.name", descKey: "ag.item.seoWatch.desc",
    connectors: ["Google Search Console"],
    prompt: "Check where my site ranks for my target keywords and flag anything that dropped, gained or fell off page one since the last check.",
    schedule: daily("07:30", ALL_DAYS),
  },
  // ---- Sales ----
  {
    id: "lead-triage", category: "sales",
    nameKey: "ag.item.leadTriage.name", descKey: "ag.item.leadTriage.desc",
    connectors: ["Gmail", "HubSpot"],
    prompt: "Check my inbox and CRM for new leads since the last check. Score each one, update the CRM, and draft a first reply for the hot ones. Skip anything that is spam or already in progress.",
    schedule: every(30, WEEKDAYS),
  },
  {
    id: "followups", category: "sales",
    nameKey: "ag.item.followups.name", descKey: "ag.item.followups.desc",
    connectors: ["Gmail", "HubSpot", "Slack"],
    prompt: "Find deals and email threads with no reply in three or more days. Draft a short, polite follow-up for each and list them so I can approve before anything is sent.",
    schedule: daily("17:00", WEEKDAYS),
  },
  {
    id: "meeting-prep", category: "sales",
    nameKey: "ag.item.meetingPrep.name", descKey: "ag.item.meetingPrep.desc",
    connectors: ["Google Calendar", "Gmail", "Slack"],
    prompt: "Look at today's calendar. For each meeting with external attendees, research who they are and what we last discussed, then send me a one-page brief before the meeting starts.",
    schedule: daily("07:45", WEEKDAYS),
  },
  {
    id: "crm-clean", category: "sales",
    nameKey: "ag.item.crmClean.name", descKey: "ag.item.crmClean.desc",
    connectors: ["HubSpot", "Salesforce"],
    prompt: "Find duplicate and stale contacts in my CRM and propose merges and cleanups for my approval. Do not change anything without it.",
    schedule: daily("16:00", [5]),
  },
  // ---- Support ----
  {
    id: "inbox-triage", category: "support",
    nameKey: "ag.item.inboxTriage.name", descKey: "ag.item.inboxTriage.desc",
    connectors: ["Gmail", "Zendesk", "Intercom"],
    prompt: "Read new support messages since the last check. Sort them by urgency, draft replies for the common ones, and flag anything angry, billing-related or about a bug for me personally.",
    schedule: every(30),
  },
  {
    id: "sla-watch", category: "support",
    nameKey: "ag.item.slaWatch.name", descKey: "ag.item.slaWatch.desc",
    connectors: ["Zendesk", "Intercom", "Slack"],
    prompt: "Check open tickets against our first-response and resolution targets. Alert me before any breach, with the ticket and how long it has been waiting.",
    schedule: every(60),
  },
  {
    id: "docs-gaps", category: "support",
    nameKey: "ag.item.docsGaps.name", descKey: "ag.item.docsGaps.desc",
    connectors: ["Zendesk", "Notion"],
    prompt: "Find the questions customers ask repeatedly that the help docs do not answer, and draft a new help article for each gap.",
    schedule: daily("16:00", [5]),
  },
  {
    id: "churn-watch", category: "support",
    nameKey: "ag.item.churnWatch.name", descKey: "ag.item.churnWatch.desc",
    connectors: ["Gmail", "Stripe", "Intercom"],
    prompt: "Look for customers going quiet — no login, no reply, no payment activity — and draft a short check-in message for each one.",
    schedule: daily("09:00", ALL_DAYS),
  },
  // ---- Operations ----
  {
    id: "standup", category: "operations",
    nameKey: "ag.item.standup.name", descKey: "ag.item.standup.desc",
    connectors: ["Slack", "Google Calendar"],
    prompt: "Collect what each teammate and agent finished yesterday and what is planned today, then post a short standup summary to the team channel.",
    schedule: daily("09:00", WEEKDAYS),
  },
  {
    id: "morning-brief", category: "operations",
    nameKey: "ag.item.morningBrief.name", descKey: "ag.item.morningBrief.desc",
    connectors: ["Gmail", "Google Calendar", "Slack"],
    prompt: "Build my morning brief: today's calendar, the overnight email that actually matters, and anything blocked or waiting on me.",
    schedule: daily("07:30", WEEKDAYS),
  },
  {
    id: "invoice-chase", category: "operations",
    nameKey: "ag.item.invoiceChase.name", descKey: "ag.item.invoiceChase.desc",
    connectors: ["Stripe", "Gmail", "QuickBooks"],
    prompt: "List unpaid invoices past their due date and draft reminder emails — gentle first, firmer on the second reminder. Keep a running note of who has been chased how many times.",
    schedule: daily("10:00", WEEKDAYS),
  },
  {
    id: "weekly-review", category: "operations",
    nameKey: "ag.item.weeklyReview.name", descKey: "ag.item.weeklyReview.desc",
    connectors: ["Slack", "Notion"],
    prompt: "Summarize the week: routines that ran, runs that failed, open loops and decisions still pending. Propose the three things worth automating or fixing next week.",
    schedule: daily("17:00", [5]),
  },
  // ---- Finance ----
  {
    id: "cashflow", category: "finance",
    nameKey: "ag.item.cashflow.name", descKey: "ag.item.cashflow.desc",
    connectors: ["Stripe", "QuickBooks", "Gmail"],
    prompt: "Pull today's income and expenses and give me a running cash position: what came in, what went out, and where the month is heading.",
    schedule: daily("18:00", ALL_DAYS),
  },
  {
    id: "subscription-audit", category: "finance",
    nameKey: "ag.item.subscriptionAudit.name", descKey: "ag.item.subscriptionAudit.desc",
    connectors: ["Gmail", "Google Sheets"],
    prompt: "List every recurring charge on my accounts and flag the subscriptions I have not used in the last 30 days, with the monthly cost of each.",
    schedule: daily("09:00", [1]),
  },
  {
    id: "receipts", category: "finance",
    nameKey: "ag.item.receipts.name", descKey: "ag.item.receipts.desc",
    connectors: ["Gmail", "Google Drive"],
    prompt: "Find receipts and invoices that arrived by email, file them by month in my drive, and flag anything missing for this month's expenses.",
    schedule: daily("20:00", ALL_DAYS),
  },
  {
    id: "price-watch", category: "finance",
    nameKey: "ag.item.priceWatch.name", descKey: "ag.item.priceWatch.desc",
    connectors: ["Browser"],
    prompt: "Check the prices of the suppliers and tools I buy from regularly. Tell me when a price changed, and by how much.",
    schedule: every(720),
  },
  // ---- Content ----
  {
    id: "blog-draft", category: "content",
    nameKey: "ag.item.blogDraft.name", descKey: "ag.item.blogDraft.desc",
    connectors: ["Notion", "Google Docs"],
    prompt: "Pick a topic from my notes, outline it and draft a full post in my voice. Save it as a draft for review — do not publish.",
    schedule: daily("10:00", [3]),
  },
  {
    id: "video-script", category: "content",
    nameKey: "ag.item.videoScript.name", descKey: "ag.item.videoScript.desc",
    connectors: ["Notion"],
    prompt: "Turn this week's notes into a video script: a hook in the first three seconds, clear beats, and a call to action at the end.",
    schedule: daily("11:00", [2]),
  },
  {
    id: "repurpose", category: "content",
    nameKey: "ag.item.repurpose.name", descKey: "ag.item.repurpose.desc",
    connectors: ["Instagram", "TikTok", "YouTube"],
    prompt: "Take this week's best post or video and turn it into three short-form posts for TikTok and Reels, each under 60 seconds when spoken.",
    schedule: daily("15:00", [5]),
  },
  {
    id: "comment-replies", category: "content",
    nameKey: "ag.item.commentReplies.name", descKey: "ag.item.commentReplies.desc",
    connectors: ["Instagram", "TikTok", "YouTube", "X"],
    prompt: "Check comments on my recent posts. Group them by theme, flag anything hostile or urgent, and draft replies for the ones that need one.",
    schedule: every(120, WEEKDAYS),
  },
  // ---- Personal ----
  {
    id: "workout-fit", category: "personal",
    nameKey: "ag.item.workoutFit.name", descKey: "ag.item.workoutFit.desc",
    connectors: ["Google Calendar"],
    prompt: "Check my calendar for today and give me a workout that fits the free time I actually have, with the exercises spelled out.",
    schedule: daily("06:00", WEEKDAYS),
  },
  {
    id: "week-plan", category: "personal",
    nameKey: "ag.item.weekPlan.name", descKey: "ag.item.weekPlan.desc",
    connectors: ["Google Calendar", "Gmail"],
    prompt: "Look at next week's calendar and draft a plan: what to prepare, what to batch, and what to say no to.",
    schedule: daily("18:00", [0]),
  },
  {
    id: "birthdays", category: "personal",
    nameKey: "ag.item.birthdays.name", descKey: "ag.item.birthdays.desc",
    connectors: ["Google Calendar", "Gmail"],
    prompt: "Check my contacts and calendar for birthdays this week and remind me about each one with a gift idea that fits what I know about them.",
    schedule: daily("08:00", ALL_DAYS),
  },
  {
    id: "reading-digest", category: "personal",
    nameKey: "ag.item.readingDigest.name", descKey: "ag.item.readingDigest.desc",
    connectors: [],
    prompt: "Find the three best articles on my topics published today and summarize each in five lines or fewer, with the link.",
    schedule: daily("21:00", ALL_DAYS),
  },
];

export function automationTemplates(category?: AutomationGalleryCategory): readonly AutomationTemplate[] {
  return category ? AUTOMATION_TEMPLATES.filter((template) => template.category === category) : AUTOMATION_TEMPLATES;
}

/** Case-insensitive match on the keys a person would type: the name, description, connectors and category. */
export function searchTemplates(query: string, category?: AutomationGalleryCategory): readonly AutomationTemplate[] {
  const needle = query.trim().toLowerCase();
  return automationTemplates(category).filter((template) => {
    if (!needle) return true;
    return [template.id, template.category, ...template.connectors].some((field) => field.toLowerCase().includes(needle));
  });
}

/** The schedule as the app's own "when" reader expects it, for the card's timing line. */
export function templateSchedule(template: AutomationTemplate): RoutineSchedule {
  const s = template.schedule;
  if (s.kind === "daily") return { type: "daily", time: s.time, weekdays: [...(s.weekdays ?? ALL_DAYS)] };
  return { type: "interval", everyMinutes: s.everyMinutes, anchorAt: 0, ...(s.weekdays ? { weekdays: [...s.weekdays] } : {}) };
}

/** The real create call behind "Use this": the same POST /api/routines the calendar editor makes. */
export function templateRoutineInput(template: AutomationTemplate, botId: string, name: string): RoutineInput {
  const weekdays = template.schedule.weekdays ? [...template.schedule.weekdays] : undefined;
  const schedule: RoutineScheduleInput = template.schedule.kind === "daily"
    ? { type: "daily", time: template.schedule.time, weekdays: weekdays ?? [...ALL_DAYS] }
    : { type: "interval", everyMinutes: template.schedule.everyMinutes, anchorAt: Date.now(), ...(weekdays ? { weekdays } : {}) };
  return {
    name,
    prompt: template.prompt,
    botId,
    enabled: true,
    durationMinutes: 30,
    schedule,
  };
}
