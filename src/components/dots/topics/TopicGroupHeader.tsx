// One channel's block inside the Topics surface: the channel is the topic group, its rows are the topics. Members
// show as a small avatar stack so a group is recognisable without opening it.
import { Hash } from "lucide-react";

import type { Bot } from "@/state/store";
import { BotAvatar } from "../../Avatar";

export function TopicGroupHeader({ groupId, groupName, memberIds, bots, count }: {
  groupId: string;
  groupName: string;
  memberIds: readonly string[];
  bots: readonly Bot[];
  count: number;
}) {
  const members = memberIds
    .map((id) => bots.find((bot) => bot.id === id))
    .filter((bot): bot is Bot => Boolean(bot))
    .slice(0, 4);
  return (
    <div className="flex items-center gap-2 px-3 pb-1 pt-4" data-topic-group={groupId}>
      <Hash size={13} strokeWidth={2} className="shrink-0 text-ink-tertiary" aria-hidden="true" />
      <span className="text-[12px] font-semibold text-ink-secondary">{groupName}</span>
      {members.length > 0 && (
        <span className="flex items-center -space-x-1.5">
          {members.map((bot) => (
            <span key={bot.id} className="rounded-full ring-1 ring-panel">
              <BotAvatar bot={bot} size={16} />
            </span>
          ))}
        </span>
      )}
      <span className="ml-auto text-[11px] tabular-nums text-ink-tertiary">{count}</span>
    </div>
  );
}
