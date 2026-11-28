import { Archive } from "lucide-react";
import { useEffect, useMemo, useState, type ComponentProps } from "react";

import { useViewerEmail } from "@/lib/default-bot";
import { t } from "@/lib/i18n";
import { lastOwnMessageAt, slowmodeWaitMs } from "@/lib/channel-slowmode";
import { Composer } from "../Composer";
import { NewConversationInstead } from "../NewConversationInstead";
import { RoomPostBlocked } from "./RoomPostBlocked";

type ComposerProps = ComponentProps<typeof Composer>;

/** What a room puts where its composer would be. */
export type ComposerMode =
  | { kind: "noRead" }
  | { kind: "archived" }
  | { kind: "blocked" }
  | { kind: "viewOnly"; bot: NonNullable<ComposerProps["members"]>[number] }
  | { kind: "compose" };

/**
 * The one decision about the composer: whether this person may write here at all.
 *
 * A channel whose exceptions deny `read` has no composer at all — there is no transcript to write under. An
 * archived channel comes next: its transcript is frozen for everyone, managers included, so the notice outranks
 * the per-caller denials below it. A denial on `post` is decided on its own, because it is the only remaining
 * case the server refuses per person. A bot this person may only view comes last, since writing in the room
 * would make every bot in it answer.
 */
export function composerMode(props: Pick<ComposerProps, "group" | "members">): ComposerMode {
  if (props.group?.callerKeys?.read === false) return { kind: "noRead" };
  if (props.group?.archivedAt != null) return { kind: "archived" };
  if (props.group?.callerKeys?.post === false) return { kind: "blocked" };
  const viewOnly = props.members?.find((bot) => bot.yourAccess === "view");
  if (viewOnly) return { kind: "viewOnly", bot: viewOnly };
  return { kind: "compose" };
}

function useSlowmodeWaitMs(group: ComposerProps["group"]): number {
  const viewerEmail = useViewerEmail();
  const seconds = group?.slowmodeSeconds ?? 0;
  const lastSentAt = useMemo(
    () => lastOwnMessageAt(group?.messages ?? [], viewerEmail ?? null),
    [group?.messages, viewerEmail],
  );
  const exempt = group?.callerKeys?.manage_channels === true;
  const [now, setNow] = useState(() => Date.now());
  const wait = slowmodeWaitMs({ seconds, lastSentAt, now, exempt });
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.min(wait, 1000));
    return () => clearTimeout(timer);
  }, [wait, lastSentAt, seconds, exempt]);
  return wait;
}

/** In place of the composer in an archived channel: the server refuses every send there, so the notice says why
 * rather than offering a box that returns a 403. Mirrors RoomPostBlocked's placement and styling. */
function RoomArchived() {
  return (
    <div
      className="pointer-events-auto mx-5 mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-hairline/60 bg-raised px-4 py-3"
      data-testid="archived-composer"
    >
      <Archive size={16} aria-hidden="true" className="shrink-0 text-ink-secondary" />
      <p className="min-w-0 flex-1 text-[13px] text-ink-secondary">
        <span className="font-medium text-ink">{t("channelArchive.composer.title")}</span>{" "}
        {t("channelArchive.composer.body")}
      </p>
    </div>
  );
}

/** A room's composer, or the reason this person cannot use one. */
export function RoomComposer(props: ComposerProps) {
  const mode = composerMode(props);
  const slowmodeWait = useSlowmodeWaitMs(mode.kind === "compose" ? props.group : undefined);
  if (mode.kind === "noRead") return null;
  if (mode.kind === "archived") return <RoomArchived />;
  if (mode.kind === "blocked") return <RoomPostBlocked />;
  if (mode.kind === "viewOnly") return <NewConversationInstead bot={mode.bot} room onNew={() => {}} />;
  return <Composer {...props} slowmodeWaitMs={slowmodeWait} />;
}