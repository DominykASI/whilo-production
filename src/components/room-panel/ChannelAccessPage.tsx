// A channel's own settings: who may see it, and what its members may do here. This is the Discord channel
// settings page, built over the two permission libraries ported from agentes-chat —
// `src/lib/channel-access.ts` (public / by-role / private) and `src/lib/channel-permissions.ts` (per-key
// exceptions layered over the workspace). The exceptions are persisted on the room itself and resolved on every
// render, so what is shown is exactly what the resolver would decide.

import { useMemo, useState } from "react";
import { ShieldCheck, Users } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import {
  CHANNEL_KEYS,
  channelPermissions,
  newOverride,
  type ChannelKey,
  type ChannelOverride,
} from "@/lib/channel-permissions";
import { accessLabelKey, accessOf, type ChannelAccessMode } from "@/lib/channel-access";
import type { Role } from "@/lib/roles";
import { useStore, type Group } from "@/state/store";
import { Segmented, SegmentedRow } from "../bot-panel/rows";

/** The three channel keys as a person would name them. */
const KEY_LABEL: Record<ChannelKey, Parameters<typeof t>[0]> = {
  read: "channelPerm.read",
  post: "channelPerm.post",
  talk_to_agents: "channelPerm.talkToAgents",
  manage_channels: "channelPerm.manageChannels",
};

/** The workspace's base permissions a channel layers over — the `everyone` role's keys. */
const basePermissions = (roles: readonly Role[]): ReadonlySet<string> => {
  const keys = new Set(roles.find((role) => role.kind === "everyone")?.permissions ?? []);
  keys.add("read");
  return keys;
};

type Verdict = "allow" | "deny" | "inherit";

/** One row per exception target (Everyone, then each role), editing what it allows and denies here. */
function OverrideRow({
  targetKey,
  label,
  overrides,
  onChange,
}: {
  targetKey: string;
  label: string;
  overrides: readonly ChannelOverride[];
  onChange: (next: ChannelOverride[]) => void;
}) {
  const mine = overrides.find((o) => (o.target === "everyone" ? targetKey === "everyone" : o.id === targetKey));

  const setKey = (key: ChannelKey, verdict: Verdict) => {
    const rest = overrides.filter((o) => o !== mine);
    const allow = (mine?.allow ?? []).filter((k) => k !== key);
    const deny = (mine?.deny ?? []).filter((k) => k !== key);
    if (verdict === "allow") allow.push(key);
    if (verdict === "deny") deny.push(key);
    const next = [...rest];
    if (allow.length || deny.length) {
      next.push(
        mine
          ? { ...mine, allow, deny }
          : { ...newOverride(targetKey === "everyone" ? "everyone" : "role", targetKey === "everyone" ? undefined : targetKey), allow, deny },
      );
    }
    onChange(next);
  };

  return (
    <div data-override-target={targetKey} className="flex flex-col gap-2 border-t border-ink/5 py-2.5 first:border-t-0">
      <span className="text-[13px] font-medium text-ink">{label}</span>
      {CHANNEL_KEYS.map((key) => {
        const value: Verdict = mine?.allow.includes(key) ? "allow" : mine?.deny.includes(key) ? "deny" : "inherit";
        return (
          <div key={key} className="flex items-center justify-between gap-3">
            <span className="text-[12px] text-ink-secondary">{t(KEY_LABEL[key])}</span>
            <Segmented
              attr={`override-${targetKey}-${key}`}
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
    </div>
  );
}

export function ChannelAccessPage({ group, roles }: { group: Group; roles: readonly Role[] }) {
  const { dispatch } = useStore();
  const overrides = useMemo(() => group.channelOverrides ?? [], [group.channelOverrides]);
  const [mode, setMode] = useState<ChannelAccessMode>(() => accessOf(group).mode);
  const hasRoles = roles.some((role) => role.kind === "custom");
  const base = useMemo(() => basePermissions(roles), [roles]);

  const patch = (next: Partial<Pick<Group, "channelOverrides" | "accessMode">>) =>
    dispatch({ type: "patchGroup", groupId: group.id, patch: next });

  const chooseMode = (next: ChannelAccessMode) => {
    if (next === "roles" && !hasRoles) return;
    setMode(next);
    patch({ accessMode: next });
  };

  const targets = useMemo(
    () => [
      { key: "everyone", label: t("channelPerm.everyone") },
      ...roles.filter((role) => role.kind === "custom").map((role) => ({ key: role.id, label: role.name })),
    ],
    [roles],
  );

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
        <div className="flex items-center gap-2 px-3.5 py-2.5">
          <ShieldCheck size={15} className="text-ink-secondary" />
          <div className="min-w-0">
            <div className="text-[13px] font-medium text-ink">{t("channelPerm.title")}</div>
            <div className="text-[12px] text-ink-secondary">{t("channelPerm.hint")}</div>
          </div>
        </div>
        <div className="px-3.5 pb-1.5">
          {targets.map((target) => (
            <OverrideRow
              key={target.key}
              targetKey={target.key}
              label={target.label}
              overrides={overrides}
              onChange={(next) => patch({ channelOverrides: next })}
            />
          ))}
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