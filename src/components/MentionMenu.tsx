import { Fragment, type ReactNode, type RefObject } from "react";
import { Bug, Landmark, Package, Puzzle, Users, type LucideIcon } from "lucide-react";
import type { Bot } from "@/state/store";
import type { TeamPerson } from "@/state/team-people";
import type { LocaleKey } from "@/locales";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { normalizeState } from "@/lib/mascot";
import { mentionRowDescription } from "@/lib/mentions";
import { BotAvatar } from "./Avatar";
import { ComposerMenuRow } from "./ComposerMenuRow";
import type { MenuMotion } from "./MenuMotion";
import { PersonFace } from "./TeamOwner";
import { DEVS_TAG } from "../../shared/devs-mention";

/** A connected thing the @ list groups under its own header: an app, a bank or a plugin. */
export type MentionSection = "apps" | "banks" | "plugins";

const SECTION_LABEL: Record<MentionSection, LocaleKey> = {
  apps: "composer.mention.section.apps",
  banks: "composer.mention.section.banks",
  plugins: "composer.mention.section.plugins",
};

const SECTION_ICON: Record<MentionSection, LucideIcon> = { apps: Puzzle, banks: Landmark, plugins: Package };

function sectionIcon(section: MentionSection): ReactNode {
  const Icon = SECTION_ICON[section];
  return (
    <span className="flex size-6 items-center justify-center rounded-full bg-raised text-ink-secondary">
      <Icon size={14} aria-hidden="true" />
    </span>
  );
}

/** One row of the @ list: a bot, a teammate on a Team Cloud, a whole team, everyone, a connected app, bank or plugin,
 * or the Whilo team (@devs). */
export type MentionChoice = { id: string; name: string; bot?: Bot; person?: TeamPerson; team?: { count: number }; all?: { count: number }; devs?: true; section?: MentionSection; description?: string };

/** The last row of every @ list: a message that tags it is a bug report the app sends to the Whilo team. */
export const DEVS_CHOICE: MentionChoice = { id: "__devs__", name: DEVS_TAG, devs: true };

/** The @ list's rows for a Team Cloud's teammates, after the bots. */
export function teammateChoices(people: readonly TeamPerson[]): MentionChoice[] {
  return people.map((person) => ({ id: `person:${person.email}`, name: person.name, person }));
}

/** The composer's @ list, shared by every composer that tags bots. */
export function MentionMenu({ listRef, motion, choices, highlight, everyoneCount, onPick, onHighlight, className }: {
  listRef: RefObject<HTMLDivElement | null>;
  motion: MenuMotion;
  choices: MentionChoice[];
  highlight: number;
  everyoneCount: number;
  onPick: (choice: MentionChoice) => void;
  onHighlight: (index: number) => void;
  className?: string;
}) {
  if (!motion.shown) return null;
  return (
    <div
      ref={listRef}
      role="listbox"
      aria-label={t("composer.mention.aria")}
      className={cn("absolute bottom-full start-2 z-20 mb-2 max-h-72 w-72 overflow-x-hidden overflow-y-auto overscroll-contain rounded-xl border border-hairline/40 bg-raised shadow-lg", motion.className, className)} {...motion.exitProps}
    >
      {choices.map((choice, i) => {
        const section = choice.section;
        const description = choice.description ?? (choice.person ? "" : choice.devs ? t("composer.mention.devsDesc") : mentionRowDescription(choice.bot ? { kind: "bot", title: choice.bot.title.trim() || (choice.bot.chiefOfStaff ? t("chat.chiefOfStaff") : "") }
          : choice.team ? { kind: "team", count: choice.team.count }
            : choice.all ? { kind: "all", count: choice.all.count } : { kind: "everyone", count: everyoneCount }));
        return (
          <Fragment key={choice.id}>
          {section && section !== choices[i - 1]?.section && (
            <div className="px-3 pb-1 pt-2.5 text-[11px] font-medium uppercase tracking-wide text-ink-tertiary">
              {t(SECTION_LABEL[section])}
            </div>
          )}
          <ComposerMenuRow
            id={`composer-mention-${choice.id}`}
            data-mention-index={i}
            role="option"
            aria-selected={i === highlight}
            onClick={() => onPick(choice)}
            onMouseEnter={() => onHighlight(i)}
            selected={i === highlight}
            icon={choice.bot ? (
              <BotAvatar
                bot={choice.bot}
                state={normalizeState(choice.bot.mascotExpression) ?? "happy"}
                size={24}
                animated={i === highlight}
              />
            ) : choice.person ? <PersonFace person={choice.person} size={24} /> : choice.section ? sectionIcon(choice.section) : choice.devs ? (
              <span className="flex size-6 items-center justify-center rounded-full bg-raised text-ink-secondary">
                <Bug size={14} aria-hidden="true" />
              </span>
            ) : (
              <span className="flex size-6 items-center justify-center rounded-full bg-raised text-ink-secondary">
                <Users size={14} aria-hidden="true" />
              </span>
            )}
            name={choice.name}
            description={description || undefined}
            kind={choice.bot ? t("composer.mention.agent") : choice.person ? t("composer.mention.person") : choice.section ? t(SECTION_LABEL[choice.section]) : choice.devs ? t("composer.mention.devs") : choice.team ? t("composer.mention.team") : t("composer.mention.channel")}
          />
          </Fragment>
        );
      })}
    </div>
  );
}
