import { useStore } from "@/state/store";
import { t } from "@/lib/i18n";
import {
  BOT_NOTICE_LEVELS,
  DEFAULT_LEVEL_KEY,
  botNoticeLevel,
  setBotNoticeLevel,
  setDefaultBotNoticeLevel,
  useBotNoticeLevels,
  type BotNoticeLevel,
} from "@/lib/bot-notification-levels";
import type { LocaleKey } from "@/locales";
import { SettingRow } from "../SettingsPrimitives";
import { Select } from "../Select";

const LEVEL_LABEL: Record<BotNoticeLevel, LocaleKey> = {
  all: "nm.level.all",
  mentions: "nm.level.mentions",
  completions: "nm.level.completions",
  mute: "nm.level.mute",
};

const LEVEL_HINT: Record<BotNoticeLevel, LocaleKey> = {
  all: "nm.level.all.hint",
  mentions: "nm.level.mentions.hint",
  completions: "nm.level.completions.hint",
  mute: "nm.level.mute.hint",
};

function LevelSelect({
  value,
  allowInherit,
  onChange,
  label,
}: {
  value: BotNoticeLevel | "";
  allowInherit: boolean;
  onChange: (level: BotNoticeLevel | null) => void;
  label: string;
}) {
  return (
    <Select
      variant="ghost"
      value={value}
      aria-label={label}
      onChange={(event) => {
        const next = event.target.value;
        onChange(next === "" ? null : (next as BotNoticeLevel));
      }}
    >
      {allowInherit && <option value="">{t("nm.level.inherit")}</option>}
      {BOT_NOTICE_LEVELS.map((level) => (
        <option key={level} value={level}>
          {t(LEVEL_LABEL[level])}
        </option>
      ))}
    </Select>
  );
}

/**
 * One row per agent plus a default row for agents without their own level. Levels quiet banners and sounds on
 * this device only; the notification inbox keeps every entry. Mount inside the notifications settings card.
 */
export function AgentNotificationMatrix() {
  const { state } = useStore();
  const levels = useBotNoticeLevels();
  const agents = state.bots.filter((bot) => !bot.hidden);
  const defaultLevel = levels[DEFAULT_LEVEL_KEY] ?? "all";

  return (
    <>
      <SettingRow title={t("nm.default.title")} subtitle={t("nm.default.subtitle")}>
        <LevelSelect
          value={defaultLevel}
          allowInherit={false}
          label={t("nm.default.title")}
          onChange={(level) => {
            if (level) setDefaultBotNoticeLevel(level);
          }}
        />
      </SettingRow>
      {agents.map((bot) => {
        const own = levels[bot.id];
        const effective = botNoticeLevel(bot.id);
        return (
          <SettingRow
            key={bot.id}
            title={bot.name}
            subtitle={own ? t(LEVEL_HINT[effective]) : t("nm.agent.inheritHint", { level: t(LEVEL_LABEL[effective]) })}
          >
            <LevelSelect
              value={own ?? ""}
              allowInherit
              label={t("nm.agent.label", { name: bot.name })}
              onChange={(level) => setBotNoticeLevel(bot.id, level)}
            />
          </SettingRow>
        );
      })}
    </>
  );
}
