import { Lock } from "lucide-react";

import { t } from "@/lib/i18n";

/** In place of the composer where this channel's permissions deny `post`: the send would be refused, so say why
 * rather than offering a box that returns a 403. */
export function RoomPostBlocked() {
  return (
    <div
      className="pointer-events-auto mx-5 mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-hairline/60 bg-raised px-4 py-3"
      data-testid="post-blocked-composer"
    >
      <Lock size={16} aria-hidden="true" className="shrink-0 text-ink-secondary" />
      <p className="min-w-0 flex-1 text-[13px] text-ink-secondary">{t("channelAccess.postBlocked")}</p>
    </div>
  );
}