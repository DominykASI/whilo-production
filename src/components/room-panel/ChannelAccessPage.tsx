// A channel's own settings: who may see it, and what its members may do here. This is the Discord channel
// settings page, built over the two permission libraries ported from agentes-chat —
// `src/lib/channel-access.ts` (public / by-role / private) and `src/lib/channel-permissions.ts` (per-key
// exceptions layered over the workspace). The exceptions are persisted on the room itself and resolved on every
// render, so what is shown is exactly what the resolver would decide.
//
// Exceptions can name `everyone`, a role, or one person — the same three targets the server's send guard
// resolves (`server/channel-access-guard.ts`). People come from the members column's team list; the page only
// edits what the caller may already do, and the server re-checks every send regardless.

import { useMemo, useState } from "react";
import { ShieldCheck, Users, X } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import {
  CHANNEL_KEYS,
  channelPermissions,
  type ChannelKey,
  type ChannelOverride,
} from "@/lib/channel-permissions";
import {
  baseChannelPermissions,
  overrideFor,
  personKey,
  targetResolution,
  withKeyVerdict,
  withoutOverride,
  type OverrideTargetRef,
} from "@/lib/channel-access-targets";
import { accessLabelKey, accessOf, type ChannelAccessMode } from "@/lib/channel-access";
import { SLOWMODE_STEPS, slowmodeWaitLabel } from "@/lib/channel-slowmode";
import type { Role } from "@/lib/roles";
import { useStore, type Group } from "@/state/store";
import { useMembersColumn } from "@/state/team-roles";
import type { ChannelMember } from "@/lib/member-groups";
import { Segmented, SegmentedRow } from "../bot-panel/rows";
import { Select } from "../Select";

type Person = Extract<ChannelMember, { kind: "person" }>;

/** A slow-mode step as a person reads it: off, then "5s" / "10m" / "6h". */
function slowmodeStepLabel(seconds: number): string {
  if (seconds <= 0) return "Off";
  return slowmodeWaitLabel(seconds * 1000);
}

/** The four channel keys as a person would name them. */
const KEY_LABEL: Record<ChannelKey, Parameters<typeof t>[0]> = {
  read: "channelPerm.read",
  post: "channelPerm.post",
  talk_to_agents: "channelPerm.talkToAgents",
  manage_channels: "channelPerm.manageChannels",
};

type Verdict = "allow" | "deny" | "inherit";

/** One exception target (Everyone, a role, or a person), editing what it allows and denies here. */
function OverrideRow({
  target,
  label,
  overrides,
  resolved,
  onChange,
  onClear,
}: {
  target: OverrideTargetRef;
  label: string;
  overrides: readonly ChannelOverride[];
  /** What a member this target reaches ends up allowed — the resolver's own answer, shown under the row. */
  resolved: Record<ChannelKey, boolean>;
  onChange: (next: ChannelOverride[]) => void;
  /** Present when the row may drop its exception: it has keys, or it was just added with none yet. */
  onClear?: () => void;
}) {
  const mine = overrideFor(overrides, target);
  const domId =
    target.target === "everyone"
      ? "everyone"
      : target.target === "role"
        ? (target.id ?? "")
        : `person-${(target.id ?? "").replace(/[^\w-]+/g, "-")}`;

  const setKey = (key: ChannelKey, verdict: Verdict) =>
    onChange(withKeyVerdict(overrides, target, key, verdict));

  return (
    <div data-override-target={domId} className="flex flex-col gap-2 border-t border-ink/5 py-2.5 first:border-t-0">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-[13px] font-medium text-ink">{label}</span>
        {onClear && (
          <button
            type="button"
            data-override-clear
            onClick={onClear}
            className="flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-ink-secondary hover:bg-ink/[0.05] hover:text-ink"
          >
            <X size={11} aria-hidden="true" />
            {t("channelPerm.clear")}
          </button>
        )}
      </div>
      {CHANNEL_KEYS.map((key) => {
        const value: Verdict = mine?.allow.includes(key) ? "allow" : mine?.deny.includes(key) ? "deny" : "inherit";
        return (
          <div key={key} className="flex items-center justify-between gap-3">
            <span className="text-[12px] text-ink-secondary">{t(KEY_LABEL[key])}</span>
            <Segmented
              attr={`override-${domId}-${key}`}
              label={t(KEY_LABEL[key])}
              value={value}
              onChange={(next) => setKey(key, next)}
              options={[
                { value: "inherit", label: t("channelPerm.inherit") },
                { value: "allow", label: t("channelPerm.allow") },
                { value: "deny", label: t("channelPerm.deny") },
              ]}
            />
          </div>
        );
      })}
      <div data-override-effective className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5">
        <span className="text-[11px] text-ink-tertiary">{t("channelPerm.effective")}</span>
        {CHANNEL_KEYS.map((key) => (
          <span
            key={key}
            data-effective-key={key}
            className={cn("text-[11px] font-medium", resolved[key] ? "text-emerald-600" : "text-red-500")}
          >
            {t(KEY_LABEL[key])}
          </span>
        ))}
      </div>
    </div>
  );
}

export function ChannelAccessPage({ group, roles }: { group: Group; roles: readonly Role[] }) {
  const { dispatch } = useStore();
  const overrides = useMemo(() => group.channelOverrides ?? [], [group.channelOverrides]);
  const [mode, setMode] = useState<ChannelAccessMode>(() => accessOf(group).mode);
  const hasRoles = roles.some((role) => role.kind === "custom");
  const base = useMemo(() => baseChannelPermissions(roles), [roles]);
  const column = useMembersColumn(group.id);
  const people = useMemo(
    () => (column?.people ?? []).filter((person): person is Person => person.kind === "person"),
    [column],
  );
  // Picked from the people list but with nothing set yet: listed until a key is chosen, never saved empty.
  const [addedPeople, setAddedPeople] = useState<readonly string[]>([]);

  const patch = (next: Partial<Pick<Group, "channelOverrides" | "accessMode" | "slowmodeSeconds">>) =>
    dispatch({ type: "patchGroup", groupId: group.id, patch: next });

  const [slowmode, setSlowmode] = useState(() => String(group.slowmodeSeconds ?? 0));

  const chooseMode = (next: ChannelAccessMode) => {
    if (next === "roles" && !hasRoles) return;
    setMode(next);
    patch({ accessMode: next });
  };

  const roleTargets = useMemo(
    () => roles.filter((role) => role.kind === "custom"),
    [roles],
  );

  // People this channel already names, plus anyone just picked and not yet answered.
  const personTargets = useMemo(() => {
    const ids = new Set<string>();
    for (const override of overrides) {
      if (override.target === "person" && override.id) ids.add(personKey(override.id));
    }
    for (const id of addedPeople) ids.add(personKey(id));
    return [...ids]
      .map((id) => ({ id, person: people.find((p) => personKey(p.userId) === id) }))
      .sort((a, b) => (a.person?.name ?? a.id).localeCompare(b.person?.name ?? b.id));
  }, [overrides, addedPeople, people]);

  const personChoices = useMemo(() => {
    const taken = new Set(personTargets.map((p) => p.id));
    return people.filter((person) => !taken.has(personKey(person.userId)));
  }, [people, personTargets]);

  const resolutionFor = (target: OverrideTargetRef, person?: Person) =>
    targetResolution(roles, overrides, target, person?.roleIds ?? []);

  const clearTarget = (target: OverrideTargetRef, personId?: string) => {
    if (personId !== undefined) setAddedPeople((list) => list.filter((id) => personKey(id) !== personId));
    if (overrideFor(overrides, target)) patch({ channelOverrides: withoutOverride(overrides, target) });
  };

  return (
    <div data-channel-access className="flex flex-col gap-3">
      <div className="rounded-xl bg-white/70 dark:bg-white/[0.04]">
        <SegmentedRow
          title={t("channelAccess.mode")}
          hint={t("channelAccess.mode.hint")}
          attr="channel-access-mode"
          label={t("channelAccess.mode")}
          value={mode}
          onChange={chooseMode}
          options={(["public", "roles", "private"] as const).map((value) => ({
            value,
            label: t(accessLabelKey(value)),
            disabled: value === "roles" && !hasRoles,
          }))}
        />
      </div>

      <div className="rounded-xl bg-white/70 dark:bg-white/[0.04]">
        <SegmentedRow
          title={t("slowmode.title")}
          hint={t("slowmode.hint")}
          attr="channel-slowmode"
          label={t("slowmode.title")}
          value={slowmode}
          onChange={(next) => {
            setSlowmode(next);
            patch({ slowmodeSeconds: next === "0" ? undefined : Number(next) });
          }}
          options={SLOWMODE_STEPS.map((value) => ({ value: String(value), label: slowmodeStepLabel(value) }))}
        />
      </div>

      <div className="rounded-xl bg-white/70 dark:bg-white/[0.04]">
        <div className="flex items-center gap-2 px-3.5 py-2.5">
          <ShieldCheck size={15} className="text-ink-secondary" />
          <div className="min-w-0">
            <div className="text-[13px] font-medium text-ink">{t("channelPerm.title")}</div>
            <div className="text-[12px] text-ink-secondary">{t("channelPerm.hint")}</div>
          </div>
        </div>
        <div className="px-3.5 pb-1.5">
          <OverrideRow
            target={{ target: "everyone" }}
            label={t("channelPerm.everyone")}
            overrides={overrides}
            resolved={resolutionFor({ target: "everyone" })}
            onChange={(next) => patch({ channelOverrides: next })}
            onClear={overrideFor(overrides, { target: "everyone" }) ? () => clearTarget({ target: "everyone" }) : undefined}
          />
          {roleTargets.map((role) => {
            const target: OverrideTargetRef = { target: "role", id: role.id };
            return (
              <OverrideRow
                key={role.id}
                target={target}
                label={role.name}
                overrides={overrides}
                resolved={resolutionFor(target)}
                onChange={(next) => patch({ channelOverrides: next })}
                onClear={overrideFor(overrides, target) ? () => clearTarget(target) : undefined}
              />
            );
          })}
          {personTargets.length > 0 && (
            <div className="px-0 pt-2 text-[11px] font-medium uppercase tracking-wide text-ink-tertiary">
              {t("channelPerm.people")}
            </div>
          )}
          {personTargets.map(({ id, person }) => {
            const target: OverrideTargetRef = { target: "person", id };
            return (
              <OverrideRow
                key={id}
                target={target}
                label={person?.name ?? id}
                overrides={overrides}
                resolved={resolutionFor(target, person)}
                onChange={(next) => patch({ channelOverrides: next })}
                onClear={() => clearTarget(target, id)}
              />
            );
          })}
          {personChoices.length > 0 && (
            <div className="flex items-center gap-2 border-t border-ink/5 py-2.5">
              <span className="shrink-0 text-[12px] text-ink-secondary">{t("channelPerm.addPerson")}</span>
              <Select
                variant="ghost"
                size="sm"
                data-channel-access-add-person
                aria-label={t("channelPerm.addPerson")}
                value=""
                onChange={(event) => {
                  const id = personKey(event.target.value);
                  if (id && !personTargets.some((p) => p.id === id)) {
                    setAddedPeople((list) => [...list, id]);
                  }
                }}
              >
                <option value="" disabled>
                  {t("channelPerm.addPerson")}
                </option>
                {personChoices.map((person) => (
                  <option key={person.userId} value={personKey(person.userId)}>
                    {person.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl bg-white/70 dark:bg-white/[0.04]">
        <div className="flex items-center gap-2 px-3.5 py-2.5">
          <Users size={15} className="text-ink-secondary" />
          <div className="min-w-0">
            <div className="text-[13px] font-medium text-ink">{t("channelPerm.resolved")}</div>
            <div className="text-[12px] text-ink-secondary">{t("channelPerm.resolved.hint")}</div>
          </div>
        </div>
        <div data-channel-perm-resolved className="flex flex-col gap-1 px-3.5 pb-2.5">
          {CHANNEL_KEYS.map((key) => {
            const may = channelPermissions(base, overrides).has(key);
            return (
              <div key={key} className="flex items-center justify-between text-[12px]">
                <span className="text-ink-secondary">{t(KEY_LABEL[key])}</span>
                <span className={cn("font-medium", may ? "text-emerald-600" : "text-red-500")}>
                  {may ? t("channelPerm.allowed") : t("channelPerm.denied")}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
