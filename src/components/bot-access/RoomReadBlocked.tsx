import { EyeOff } from "lucide-react";

import { t } from "@/lib/i18n";

/** The whole channel, where this channel's permissions deny `read`: there is no transcript to show, so the surface
 * says so rather than rendering an empty conversation the server would not have sent. */
export function RoomReadBlocked({ name }: { name: string }) {
  return (
    <div
      className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-8 text-center"
      data-testid="read-blocked-room"
    >
      <EyeOff size={22} aria-hidden="true" className="text-ink-secondary" />
      <p className="text-[15px] font-medium text-ink">{t("channelAccess.readBlockedTitle", { name })}</p>
      <p className="max-w-sm text-[13px] text-ink-secondary">{t("channelAccess.readBlockedBody")}</p>
    </div>
  );
}