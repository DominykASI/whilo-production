import { useMemo, useState } from "react";
import { CheckCircle2, CircleAlert, CircleDot, CircleSlash, Hand, Plus, Target, Trash2, Users, X } from "lucide-react";

import { BotAvatar, InitialsAvatar } from "@/components/Avatar";
import { cn } from "@/lib/cn";
import { activeLocale, t } from "@/lib/i18n";
import { placeInitials } from "@/lib/places";
import { localizedRelativeTime } from "@/lib/relative-time";
import {
  missionCurrentIndex,
  missionOnboardingSegment,
  missionProgress,
  missionSections,
  missionThreads,
  type MissionOwnerSource,
  type MissionThreadRef,
} from "@/lib/missions";
import type { LocaleKey } from "@/locales";
import type { MissionStatus, WireMission } from "../../../shared/wire.ts";

const STATUS_ICON: Record<MissionStatus, typeof CircleDot> = {
  active: CircleDot,
  blocked: CircleSlash,
  done: CheckCircle2,
};

const STATUS_TINT: Record<MissionStatus, string> = {
  active: "text-accent",
  blocked: "text-warning",
  done: "text-ink-secondary",
};

const STARTER_KEYS = {
  work: ["ms.starter.work.1", "ms.starter.work.2"],
  personal: ["ms.starter.personal.1", "ms.starter.personal.2"],
  generic: ["ms.starter.generic.1", "ms.starter.generic.2"],
} as const;

export interface MissionDraft {
  title: string;
  goal?: string;
}

export interface MissionsViewProps {
  missions: readonly WireMission[];
  owners: readonly MissionOwnerSource[];
  onOpenThread?: (ref: MissionThreadRef) => void;
  onSetStatus?: (mission: WireMission, status: MissionStatus) => void;
  onDelete?: (mission: WireMission) => void;
  onCreate?: (draft: MissionDraft) => void;
  onLink?: (mission: WireMission, threadId: string) => void;
  onUnlink?: (mission: WireMission, threadId: string) => void;
  onBrowseMarketplace?: () => void;
}

/** The owner's face on a mission row: a bot keeps its mascot or photo, a room
 * falls back to initials. */
function OwnerAvatar({ owner, size = 18 }: { owner?: MissionOwnerSource; size?: number }) {
  const avatar = owner?.avatar;
  if (avatar?.kind === "bot" && avatar.color) {
    return (
      <BotAvatar
        bot={{
          name: avatar.name,
          color: avatar.color,
          avatarUrl: avatar.avatarUrl,
          avatarCrop: avatar.avatarCrop,
          avatarZoom: avatar.avatarZoom,
          avatarFocusX: avatar.avatarFocusX,
          avatarFocusY: avatar.avatarFocusY,
          mascotBody: avatar.mascotBody,
          mascotFaceColor: avatar.mascotFaceColor,
        }}
        size={size}
      />
    );
  }
  return <InitialsAvatar initials={placeInitials(avatar?.name ?? owner?.name ?? "?")} size={size} />;
}

function NewMissionForm({ onCreate, onCancel }: { onCreate: (draft: MissionDraft) => void; onCancel: () => void }) {
  const [title, setTitle] = useState("");
  const [goal, setGoal] = useState("");
  const segment = missionOnboardingSegment();
  const starters = STARTER_KEYS[segment ?? "generic"];
  const submit = () => {
    const outcome = goal.trim();
    // The API wants a title; when only the outcome is written, the outcome
    // names the mission until the person retitles it.
    const name = title.trim() || outcome.slice(0, 200);
    if (!name) return;
    onCreate({ title: name, ...(outcome ? { goal: outcome } : {}) });
  };
  return (
    <form
      className="mx-auto flex w-full max-w-3xl flex-col gap-2 rounded-2xl border border-hairline bg-card p-4"
      onSubmit={(event) => { event.preventDefault(); submit(); }}
    >
      <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">{t("ms.create.lead")}</span>
      <input
        autoFocus
        value={goal}
        onChange={(event) => setGoal(event.target.value)}
        placeholder={t("ms.field.outcome")}
        className="w-full rounded-lg border border-hairline bg-inset px-3 py-2 text-sm text-ink outline-none placeholder:text-ink-secondary focus:border-accent"
      />
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-ink-secondary">{t("ms.starters")}</span>
        {starters.map((starter) => (
          <button
            key={starter}
            type="button"
            onClick={() => { setTitle(t(`${starter}.title` as LocaleKey)); setGoal(t(`${starter}.goal` as LocaleKey)); }}
            className="rounded-full border border-hairline px-2.5 py-1 text-[11px] text-ink-secondary transition-colors hover:border-accent/40 hover:text-ink"
          >
            {t(`${starter}.title` as LocaleKey)}
          </button>
        ))}
      </div>
      <input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder={t("missions.field.title")}
        aria-label={t("missions.field.title")}
        className="w-full rounded-lg border border-hairline bg-inset px-3 py-2 text-sm text-ink outline-none placeholder:text-ink-secondary focus:border-accent"
      />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-full px-3 py-1.5 text-sm text-ink-secondary transition-colors hover:text-ink">
          {t("missions.cancel")}
        </button>
        <button type="submit" disabled={!title.trim() && !goal.trim()} className="rounded-full bg-accent px-3.5 py-1.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40">
          {t("missions.create")}
        </button>
      </div>
    </form>
  );
}

function MissionCard({ mission, owners, onOpenThread, onSetStatus, onDelete, onLink, onUnlink }: {
  mission: WireMission;
  owners: readonly MissionOwnerSource[];
  onOpenThread?: (ref: MissionThreadRef) => void;
  onSetStatus?: (mission: WireMission, status: MissionStatus) => void;
  onDelete?: (mission: WireMission) => void;
  onLink?: (mission: WireMission, threadId: string) => void;
  onUnlink?: (mission: WireMission, threadId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [linkPick, setLinkPick] = useState("");
  const threads = useMemo(() => missionThreads(mission, owners), [mission, owners]);
  const progress = useMemo(() => missionProgress(mission, owners), [mission, owners]);
  const current = useMemo(() => missionCurrentIndex(mission, owners), [mission, owners]);
  const cardOwners = useMemo(() => {
    const ids = [...new Set(threads.map((thread) => thread.ownerId))];
    return ids.slice(0, 3).map((id) => owners.find((owner) => owner.id === id));
  }, [threads, owners]);
  const linkable = useMemo(() => {
    const linked = new Set(mission.taskIds);
    const rows: { threadId: string; label: string }[] = [];
    for (const owner of owners) {
      if (owner.threadId && !linked.has(owner.threadId)) rows.push({ threadId: owner.threadId, label: owner.name });
      for (const task of owner.tasks ?? []) {
        if (!linked.has(task.threadId)) rows.push({ threadId: task.threadId, label: `${owner.name} · ${task.title?.trim() || owner.name}` });
      }
    }
    return rows;
  }, [mission.taskIds, owners]);
  const StatusIcon = STATUS_ICON[mission.status];
  const when = localizedRelativeTime(mission.updatedAt, activeLocale());
  const statuses: MissionStatus[] = ["active", "blocked", "done"];
  const progressPct = progress.resolved > 0 ? Math.round((progress.done / progress.resolved) * 100) : 0;

  return (
    <section className="overflow-hidden rounded-2xl border border-hairline bg-card">
      <button type="button" onClick={() => setOpen((value) => !value)} className="relative flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.02]">
        <StatusIcon className={cn("h-4 w-4 shrink-0", STATUS_TINT[mission.status])} strokeWidth={2} />
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate text-sm font-medium text-ink", mission.status === "done" && "text-ink-secondary")}>{mission.title}</span>
          {mission.goal ? <span className="block truncate text-xs text-ink-secondary">{mission.goal}</span> : null}
        </span>
        {cardOwners.length > 0 ? (
          <span className="flex shrink-0 items-center -space-x-1.5">
            {cardOwners.map((owner, index) => (
              <span key={owner?.id ?? index} className="rounded-full ring-2 ring-card" title={owner?.name}>
                <OwnerAvatar owner={owner} size={20} />
              </span>
            ))}
          </span>
        ) : null}
        <span className="hidden shrink-0 text-xs text-ink-secondary sm:block">
          {progress.resolved > 0
            ? `${t("missions.progress", { done: progress.done, total: progress.resolved })}${progress.running > 0 ? ` · ${t(progress.running === 1 ? "ms.running.one" : "ms.running.many", { count: progress.running })}` : ""}`
            : t("missions.noThreads")}
        </span>
        <span className="shrink-0 text-xs text-ink-secondary">{when}</span>
        {progress.resolved > 0 ? (
          <span className="absolute inset-x-0 bottom-0 h-0.5 bg-white/[0.05]" aria-hidden>
            <span className={cn("block h-full transition-[width]", mission.status === "done" ? "bg-ink-secondary/50" : "bg-accent/70")} style={{ width: `${progressPct}%` }} />
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="flex flex-col gap-3 border-t border-hairline px-4 py-3">
          {mission.status === "blocked" ? (
            <div className="flex items-center gap-2 rounded-lg border border-warning/25 bg-warning/10 px-3 py-2">
              <CircleAlert className="h-3.5 w-3.5 shrink-0 text-warning" strokeWidth={2} />
              <span className="min-w-0 flex-1 text-xs text-ink">{t("ms.blocked.hint")}</span>
              {onSetStatus ? (
                <button type="button" onClick={() => onSetStatus(mission, "active")} className="shrink-0 rounded-full border border-warning/30 px-2.5 py-1 text-[11px] font-medium text-warning transition-colors hover:bg-warning/15">
                  {t("ms.blocked.resume")}
                </button>
              ) : null}
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-1.5">
            {statuses.map((status) => (
              <button
                key={status}
                type="button"
                disabled={mission.status === status}
                onClick={() => onSetStatus?.(mission, status)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs transition-colors",
                  mission.status === status
                    ? "border-accent/40 bg-accent/10 text-accent"
                    : "border-hairline text-ink-secondary hover:text-ink",
                )}
              >
                {t(`missions.status.${status}` as const)}
              </button>
            ))}
            {onDelete ? (
              <button type="button" onClick={() => onDelete(mission)} className="ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs text-ink-secondary transition-colors hover:text-red-400">
                <Trash2 className="h-3 w-3" />
                {t("missions.delete")}
              </button>
            ) : null}
          </div>

          <ul className="flex flex-col">
            {threads.length === 0 ? (
              <li className="py-1 text-xs text-ink-secondary">{t("missions.noThreadsLinked")}</li>
            ) : threads.map((thread, index) => {
              const isCurrent = index === current && !thread.done;
              return (
                <li key={thread.threadId} className={cn("group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-white/[0.03]", isCurrent && "bg-accent/[0.06]")}>
                  {thread.done
                    ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-ink-secondary" strokeWidth={2} />
                    : isCurrent
                      ? <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-accent/15 text-[10px] font-semibold text-accent ring-2 ring-accent/30">{thread.step}</span>
                      : <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-hairline text-[10px] text-ink-secondary">{thread.step}</span>}
                  <button
                    type="button"
                    onClick={() => onOpenThread?.(thread)}
                    className="min-w-0 flex-1 truncate text-left text-sm text-ink hover:underline"
                  >
                    {thread.title}
                  </button>
                  {isCurrent ? <span className="shrink-0 rounded-full bg-accent/10 px-1.5 py-0.5 text-[10px] font-medium text-accent">{t("ms.step.current")}</span> : null}
                  {thread.waitingOnYou && !thread.done ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warning/10 px-1.5 py-0.5 text-[10px] font-medium text-warning">
                      <Hand className="h-3 w-3" strokeWidth={2} />
                      {t("ms.step.waitingYou")}
                    </span>
                  ) : null}
                  {thread.waitingOnTeammates && !thread.done && !thread.waitingOnYou ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary">
                      <Users className="h-3 w-3" strokeWidth={2} />
                      {t("ms.step.waitingTeam")}
                    </span>
                  ) : null}
                  {thread.running && !thread.done && !isCurrent ? <CircleDot className="h-3.5 w-3.5 shrink-0 animate-pulse text-accent" strokeWidth={2} /> : null}
                  <span className="shrink-0 text-[11px] text-ink-secondary">{thread.ownerName}</span>
                  {onUnlink ? (
                    <button
                      type="button"
                      aria-label={t("missions.unlink")}
                      onClick={() => onUnlink(mission, thread.threadId)}
                      className="shrink-0 rounded p-0.5 text-ink-secondary opacity-0 transition-opacity hover:text-ink group-hover:opacity-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>

          {onLink && linkable.length > 0 ? (
            <form
              className="flex items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (!linkPick) return;
                onLink(mission, linkPick);
                setLinkPick("");
              }}
            >
              <select
                value={linkPick}
                onChange={(event) => setLinkPick(event.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-hairline bg-inset px-2.5 py-1.5 text-sm text-ink outline-none focus:border-accent"
              >
                <option value="">{t("missions.linkThread")}</option>
                {linkable.map((row) => <option key={row.threadId} value={row.threadId}>{row.label}</option>)}
              </select>
              <button type="submit" disabled={!linkPick} className="rounded-full bg-accent px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40">
                {t("missions.add")}
              </button>
            </form>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/** Pure view: missions grouped by status with their linked threads resolved
 * against the bots and rooms the client already holds. */
export function MissionsView({ missions, owners, onOpenThread, onSetStatus, onDelete, onCreate, onLink, onUnlink, onBrowseMarketplace }: MissionsViewProps) {
  const [creating, setCreating] = useState(false);
  const sections = useMemo(() => missionSections(missions), [missions]);
  const order: { status: MissionStatus; label: string }[] = [
    { status: "active", label: t("missions.status.active") },
    { status: "blocked", label: t("missions.status.blocked") },
    { status: "done", label: t("missions.status.done") },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col bg-app text-ink">
      <header className="flex items-center justify-between gap-4 px-6 pt-6 pb-4">
        <div className="flex items-baseline gap-3">
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight"><Target className="h-5 w-5 text-accent" strokeWidth={2} />{t("missions.title")}</h1>
          <span className="rounded-full border border-hairline bg-inset px-2 py-0.5 text-xs text-ink-secondary">{missions.length}</span>
        </div>
        {onCreate ? (
          <button type="button" onClick={() => setCreating((value) => !value)} className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 text-sm font-medium text-white transition-opacity hover:opacity-90">
            <Plus className="h-3.5 w-3.5" />
            {t("missions.new")}
          </button>
        ) : null}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-6">
        {creating && onCreate ? (
          <div className="pb-4"><NewMissionForm onCreate={(draft) => { onCreate(draft); setCreating(false); }} onCancel={() => setCreating(false)} /></div>
        ) : null}
        {missions.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-hairline bg-card"><Target className="h-6 w-6 text-ink-secondary" strokeWidth={1.5} /></span>
            <p className="text-base font-medium">{t("missions.empty.title")}</p>
            <p className="max-w-xs text-sm text-ink-secondary">{t("missions.empty.body")}</p>
            <div className="mt-2 flex items-center gap-2">
              {onCreate ? <button type="button" onClick={() => setCreating(true)} className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90">{t("missions.new")}</button> : null}
              {onBrowseMarketplace ? (
                <button type="button" onClick={onBrowseMarketplace} className="rounded-full border border-hairline px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-white/[0.04]">
                  {t("ms.empty.marketplace")}
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 py-2">
            {order.map(({ status, label }) => {
              const items = sections[status];
              if (items.length === 0) return null;
              return (
                <section key={status} className="flex flex-col gap-2">
                  <div className="flex items-center gap-2 px-1 pb-1">
                    <h2 className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">{label}</h2>
                    <span className="rounded-full bg-white/[0.06] px-1.5 text-[11px] text-ink-secondary">{items.length}</span>
                  </div>
                  {items.map((mission) => (
                    <MissionCard
                      key={mission.id}
                      mission={mission}
                      owners={owners}
                      onOpenThread={onOpenThread}
                      onSetStatus={onSetStatus}
                      onDelete={onDelete}
                      onLink={onLink}
                      onUnlink={onUnlink}
                    />
                  ))}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
