import { useMemo, useState } from "react";
import { CheckCircle2, CircleDot, CircleSlash, Plus, Target, Trash2, X } from "lucide-react";

import { cn } from "@/lib/cn";
import { activeLocale, t } from "@/lib/i18n";
import { localizedRelativeTime } from "@/lib/relative-time";
import { missionProgress, missionSections, missionThreads, type MissionOwnerSource, type MissionThreadRef } from "@/lib/missions";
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
}

function NewMissionForm({ onCreate, onCancel }: { onCreate: (draft: MissionDraft) => void; onCancel: () => void }) {
  const [title, setTitle] = useState("");
  const [goal, setGoal] = useState("");
  const submit = () => {
    const trimmed = title.trim();
    if (!trimmed) return;
    onCreate({ title: trimmed, ...(goal.trim() ? { goal: goal.trim() } : {}) });
  };
  return (
    <form
      className="mx-auto flex w-full max-w-3xl flex-col gap-2 rounded-2xl border border-hairline bg-card p-4"
      onSubmit={(event) => { event.preventDefault(); submit(); }}
    >
      <input
        autoFocus
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder={t("missions.field.title")}
        className="w-full rounded-lg border border-hairline bg-inset px-3 py-2 text-sm text-ink outline-none placeholder:text-ink-secondary focus:border-accent"
      />
      <input
        value={goal}
        onChange={(event) => setGoal(event.target.value)}
        placeholder={t("missions.field.goal")}
        className="w-full rounded-lg border border-hairline bg-inset px-3 py-2 text-sm text-ink outline-none placeholder:text-ink-secondary focus:border-accent"
      />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-full px-3 py-1.5 text-sm text-ink-secondary transition-colors hover:text-ink">
          {t("missions.cancel")}
        </button>
        <button type="submit" disabled={!title.trim()} className="rounded-full bg-accent px-3.5 py-1.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40">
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

  return (
    <section className="overflow-hidden rounded-2xl border border-hairline bg-card">
      <button type="button" onClick={() => setOpen((value) => !value)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.02]">
        <StatusIcon className={cn("h-4 w-4 shrink-0", STATUS_TINT[mission.status])} strokeWidth={2} />
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate text-sm font-medium text-ink", mission.status === "done" && "text-ink-secondary")}>{mission.title}</span>
          {mission.goal ? <span className="block truncate text-xs text-ink-secondary">{mission.goal}</span> : null}
        </span>
        <span className="hidden shrink-0 text-xs text-ink-secondary sm:block">
          {progress.resolved > 0 ? t("missions.progress", { done: progress.done, total: progress.resolved }) : t("missions.noThreads")}
        </span>
        <span className="shrink-0 text-xs text-ink-secondary">{when}</span>
      </button>

      {open ? (
        <div className="flex flex-col gap-3 border-t border-hairline px-4 py-3">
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
            ) : threads.map((thread) => (
              <li key={thread.threadId} className="group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-white/[0.03]">
                {thread.running && !thread.done
                  ? <CircleDot className="h-3.5 w-3.5 shrink-0 animate-pulse text-accent" strokeWidth={2} />
                  : thread.done
                    ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-ink-secondary" strokeWidth={2} />
                    : <CircleDot className="h-3.5 w-3.5 shrink-0 text-ink-secondary/50" strokeWidth={2} />}
                <button
                  type="button"
                  onClick={() => onOpenThread?.(thread)}
                  className="min-w-0 flex-1 truncate text-left text-sm text-ink hover:underline"
                >
                  {thread.title}
                </button>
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
            ))}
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
export function MissionsView({ missions, owners, onOpenThread, onSetStatus, onDelete, onCreate, onLink, onUnlink }: MissionsViewProps) {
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
            {onCreate ? <button type="button" onClick={() => setCreating(true)} className="mt-2 rounded-full bg-accent px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90">{t("missions.new")}</button> : null}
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

