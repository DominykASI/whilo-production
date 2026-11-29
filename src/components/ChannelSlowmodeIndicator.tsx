import { Timer } from "lucide-react";

import type { Group } from "@/state/store";
import { SLOWMODE_STEPS, slowmodeWaitLabel } from "@/lib/channel-slowmode";
import { t } from "@/lib/i18n";

export function slowmodeDurationLabel(seconds: number): string {
  // Reuse shared wait label formatting by converting seconds to ms-equivalent label units.
  // slowmodeWaitLabel expects ms and formats minutes/seconds; for whole seconds it's exact.
  return slowmodeWaitLabel(seconds * 1000);
}

export function ChannelSlowmodeIndicator({ group }: { group: Pick<Group, "slowmodeSeconds"> }) {
  const seconds = group.slowmodeSeconds ?? 0;
  if (seconds <= 0) return null;
  const known = (SLOWMODE_STEPS as readonly number[]).includes(seconds);
  const duration = known ? slowmodeDurationLabel(seconds) : `${seconds}s`;
  return (
    <div
      data-testid="channel-slowmode-indicator"
      className="mx-5 mb-2 flex items-center gap-2 rounded-xl border border-hairline/50 bg-raised/70 px-3 py-2 text-[12px] text-ink-secondary"
      role="status"
    >
      <Timer size={14} aria-hidden="true" className="shrink-0" />
      <span>{t("channelSlowmode.indicator", { duration })}</span>
    </div>
  );
}
