import { useMemo } from "react";
import { Bot as BotIcon, Crown } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { memberCount, memberGroups, memberRoleColor, type ChannelMember, type Presence } from "@/lib/member-groups";
import type { Role } from "@/lib/roles";
import { BotAvatar } from "../Avatar";
import type { Bot } from "@/state/store";

const PRESENCE_DOT: Record<Presence, string> = {
  online: "bg-emerald-500",
  away: "bg-amber-500",
  busy: "bg-red-500",
  offline: "bg-ink-tertiary",
};

const ROLE_MARK: Record<string, string> = {
  violet: "text-violet-400",
  blue: "text-sky-400",
  green: "text-emerald-400",
  red: "text-red-400",
  amber: "text-amber-400",
  pink: "text-pink-400",
};

function PresenceDot({ presence }: { presence?: Presence }) {
  return <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", PRESENCE_DOT[presence ?? "offline"])} />;
}

/**
 * A channel's members as the members column lists them: grouped by hoisted role, then the agents,
 * then everyone online, then whoever is off — each person's name in their highest role's mark.
 */
export function RoomMembersColumn({
  bots,
  roles,
  people = [],
}: {
  bots: Bot[];
  roles: Role[];
  people?: Extract<ChannelMember, { kind: "person" }>[];
}) {
  const groups = useMemo(() => {
    const agents: Extract<ChannelMember, { kind: "agent" }>[] = bots.map((bot) => ({
      kind: "agent",
      id: bot.id,
      name: bot.name,
      busy: Boolean((bot as { working?: boolean }).working),
      off: false,
    }));
    return memberGroups({ people, agents, roles });
  }, [bots, roles, people]);

  const total = memberCount(groups);
  if (total === 0) {
    return <p data-room-members-empty className="px-1 text-[13px] text-ink-secondary">{t("room.panel.noMembers")}</p>;
  }

  return (
    <div data-room-members-column className="flex flex-col gap-4">
      {groups.map((group) => (
        <section key={group.key} data-member-group={group.key} className="flex flex-col gap-1">
          <h3 className="flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-ink-tertiary">
            {group.role ? (
              <span className={cn(ROLE_MARK[group.role.color] ?? "text-ink-tertiary")}>{group.role.name}</span>
            ) : group.key === "owner" ? (
              <><Crown size={11} aria-hidden="true" />{t("room.panel.owners")}</>
            ) : group.key === "agents" ? (
              <><BotIcon size={11} aria-hidden="true" />{t("room.panel.agents")}</>
            ) : group.key === "online" ? (
              t("room.panel.online")
            ) : (
              t("room.panel.offline")
            )}
            <span className="font-normal normal-case text-ink-tertiary/70">{group.rows.length}</span>
          </h3>
          <ul className="flex flex-col">
            {group.rows.map((row) => (
              <li key={row.kind === "person" ? row.userId : row.id} className="flex items-center gap-2 rounded-lg px-1 py-1.5 hover:bg-ink/[0.03]">
                {row.kind === "agent" ? (
                  <>
                    <BotAvatar bot={bots.find((bot) => bot.id === row.id)!} state="happy" size={24} animated={false} />
                    <span className="min-w-0 flex-1 truncate text-[13px] text-ink">{row.name}</span>
                    <PresenceDot presence={row.off ? "offline" : row.busy ? "busy" : "online"} />
                  </>
                ) : (
                  <>
                    <span className="size-6 shrink-0 rounded-full bg-ink/10" aria-hidden="true" />
                    <span className={cn("min-w-0 flex-1 truncate text-[13px]", ROLE_MARK[memberRoleColor(row, roles) ?? ""] ?? "text-ink")}>{row.name}</span>
                    <PresenceDot presence={row.presence} />
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}