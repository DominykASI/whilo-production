import type { ComponentProps } from "react";

import { Composer } from "../Composer";
import { NewConversationInstead } from "../NewConversationInstead";
import { RoomPostBlocked } from "./RoomPostBlocked";

type ComposerProps = ComponentProps<typeof Composer>;

/** What a room puts where its composer would be. */
export type ComposerMode =
  | { kind: "noRead" }
  | { kind: "blocked" }
  | { kind: "viewOnly"; bot: NonNullable<ComposerProps["members"]>[number] }
  | { kind: "compose" };

/**
 * The one decision about the composer: whether this person may write here at all.
 *
 * A channel whose exceptions deny `read` has no composer at all — there is no transcript to write under. A denial
 * on `post` comes next and is decided on its own, because it is the only case that cannot be worked around: the
 * server refuses the send. A bot this person may only view comes last, since writing in the room would make every
 * bot in it answer.
 */
export function composerMode(props: Pick<ComposerProps, "group" | "members">): ComposerMode {
  if (props.group?.callerKeys?.read === false) return { kind: "noRead" };
  if (props.group?.callerKeys?.post === false) return { kind: "blocked" };
  const viewOnly = props.members?.find((bot) => bot.yourAccess === "view");
  if (viewOnly) return { kind: "viewOnly", bot: viewOnly };
  return { kind: "compose" };
}

/** A room's composer, or the reason this person cannot use one. */
export function RoomComposer(props: ComposerProps) {
  const mode = composerMode(props);
  if (mode.kind === "noRead") return null;
  if (mode.kind === "blocked") return <RoomPostBlocked />;
  if (mode.kind === "viewOnly") return <NewConversationInstead bot={mode.bot} room onNew={() => {}} />;
  return <Composer {...props} />;
}