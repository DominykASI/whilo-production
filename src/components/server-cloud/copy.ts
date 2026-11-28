import { tFromServer } from "@/lib/i18n";

export const SERVER_CLOUD_COPY = {
  "serverCloud.title": "Whilo Cloud",
  "serverCloud.subtitle": "Your always-on cloud computer: your bots keep working even when this computer is off.",
  "serverCloud.refresh": "Refresh",
  "serverCloud.refreshing": "Refreshing",
  "serverCloud.newServer": "Buy a Cloud",
  "serverCloud.signIn": "Sign in to Whilo Cloud",
  "serverCloud.managePlan": "Manage plan",
  "serverCloud.loading": "Loading your Cloud",
  "serverCloud.sectionTitle": "Your clouds",
  "serverCloud.sectionCount": "{count} clouds",
  "serverCloud.sectionCountOne": "1 cloud",

  "serverCloud.kpi.clouds": "Clouds",
  "serverCloud.kpi.active": "Running now",
  "serverCloud.kpi.activeHint": "{count} asleep or stopped",
  "serverCloud.kpi.activeAllUp": "All running",
  "serverCloud.kpi.activeSomeOff": "Some are asleep",
  "serverCloud.kpi.plan": "Your plan",
  "serverCloud.kpi.planHint": "Billed to this account",
  "serverCloud.kpi.noPlan": "No plan yet",
  "serverCloud.kpi.trial": "Free trial",
  "serverCloud.kpi.cost": "Monthly cost",
  "serverCloud.kpi.costHint": "For your clouds, per month",
  "serverCloud.kpi.costUnknown": "Not priced here",

  "serverCloud.hero.firstTitle": "Start with Whilo Cloud",
  "serverCloud.hero.firstBody": "One always-on cloud computer of your own. Your bots keep working while this computer is closed, and you open it from any device in one click.",
  "serverCloud.hero.moreTitle": "Add another cloud",
  "serverCloud.hero.moreBody": "A second cloud of your own, with its own disk and bots, separate from this one.",
  "serverCloud.hero.signedOutTitle": "Sign in to see your clouds",
  "serverCloud.hero.signedOutBody": "Your clouds, their plan and their status live in your Whilo Cloud account. Sign in to open them here.",
  "serverCloud.hero.reauthTitle": "Sign in again",
  "serverCloud.hero.reauthBody": "Your Whilo Cloud sign-in has ended on this device. Sign in again to see and open your clouds.",
  "serverCloud.hero.from": "From {price} a month",

  "serverCloud.empty.action": "Start with Whilo Cloud",
  "serverCloud.empty.alwaysOn": "Always on",
  "serverCloud.empty.alwaysOnBody": "Turns keep running while this computer is closed.",
  "serverCloud.empty.private": "Private to you",
  "serverCloud.empty.privateBody": "Each cloud is yours alone, with its own disk and backups.",
  "serverCloud.empty.anywhere": "Open anywhere",
  "serverCloud.empty.anywhereBody": "Connect from any device and take the screen over in one click.",

  "serverCloud.card.myCloud": "My Cloud",
  "serverCloud.card.teamCloud": "Team cloud",
  "serverCloud.card.anotherCloud": "Your cloud",
  "serverCloud.card.planUnknown": "Whilo Cloud",
  "serverCloud.card.perMonth": "/month",
  "serverCloud.card.settingUp": "Setting up",
  "serverCloud.card.lastSeen": "Last seen {when}",
  "serverCloud.card.deleteAfter": "Files are deleted {when}",
  "serverCloud.card.update": "Update available: {version}",

  "serverCloud.cloudStatus.checkout": "Waiting for payment",
  "serverCloud.cloudStatus.setting_up": "Setting up",
  "serverCloud.cloudStatus.ready": "Running",
  "serverCloud.cloudStatus.stopped": "Stopped",
  "serverCloud.cloudStatus.payment_problem": "Payment problem",
  "serverCloud.cloudStatus.ended": "Ended",
  "serverCloud.cloudStatus.offline": "Offline",
  "serverCloud.cloudStatus.asleep": "Asleep",
  "serverCloud.cloudStatus.waking": "Waking",

  "serverCloud.action.open": "Open",
  "serverCloud.action.renew": "Renew plan",

  "serverCloud.error.title": "Something went wrong. Try again.",
} as const;

export type ServerCloudCopyKey = keyof typeof SERVER_CLOUD_COPY;

export function scLabel(key: ServerCloudCopyKey, params?: Record<string, string | number>): string {
  const english = fill(SERVER_CLOUD_COPY[key], params);
  return tFromServer(key, english, params) ?? english;
}

function fill(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (Object.hasOwn(params, name) ? String(params[name]) : match));
}