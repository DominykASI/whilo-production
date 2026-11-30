import { Plus } from "lucide-react";

import { t } from "@/lib/i18n";
import { BotAvatar } from "@/components/Avatar";
import type { Bot } from "@/state/store";
import { botCardStatus, type BotCardStatus } from "./bots/bots-activity";

export interface DotsRailProps {
  agents: readonly Bot[];
  /** The app's pending-queue map; `botCardStatus` reads it for the queued dot. */
  queued: Record<string, unknown[]>;
  selectedAgentId: string | null;
  onSelectAgent: (bot: Bot) => void;
  onNewAgent: () => void;
}

const STATUS_LABEL_KEY = {
  waiting: "dots.shell.status.waiting",
  working: "dots.shell.status.working",
  teammate: "dots.shell.status.teammate",
  queued: "dots.shell.status.queued",
  unread: "dots.shell.status.unread",
  idle: "dots.shell.status.idle",
} as const satisfies Record<BotCardStatus, Parameters<typeof t>[0]>;

/**
 * The dots icon rail: the agent roster as avatar buttons with a status dot,
 * the way openbot.run's server rail reads. Agents, not pages — the section
 * list beside it owns navigation. The dot resolves waiting > working >
 * teammate > queued > unread > idle, same order as the Bots cards.
 */
export function DotsRail({ agents, queued, selectedAgentId, onSelectAgent, onNewAgent }: DotsRailProps) {
  return (
    <nav className="dots-rail" aria-label={t("dots.shell.rail.label")} data-dots-rail>
      <div className="dots-rail-head" aria-hidden="true">
        <span className="dots-rail-mark" />
      </div>
      <div className="dots-rail-list">
        {agents.map((bot) => {
          const status = botCardStatus(bot, queued);
          const active = bot.id === selectedAgentId;
          return (
            <button
              key={bot.id}
              type="button"
              className="dots-rail-agent"
              data-active={active ? "" : undefined}
              aria-label={`${bot.name}, ${t(STATUS_LABEL_KEY[status])}`}
              aria-current={active ? "true" : undefined}
              onClick={() => onSelectAgent(bot)}
            >
              <BotAvatar bot={bot} size={36} />
              <span className="dots-rail-dot" data-status={status} aria-hidden="true" />
            </button>
          );
        })}
        {agents.length === 0 && <p className="dots-rail-empty">{t("dots.shell.rail.empty")}</p>}
      </div>
      <button
        type="button"
        className="dots-rail-add"
        aria-label={t("dots.shell.rail.new")}
        onClick={onNewAgent}
      >
        <Plus size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </nav>
  );
}
