import { t } from "@/lib/i18n";
import { setActionSounds, setTaskSound, useActionSounds, useTaskSound } from "@/lib/task-sounds";
import { SettingRow, Switch } from "./SettingsPrimitives";

export function TaskSoundRow() {
  const enabled = useTaskSound();
  return (
    <SettingRow title={t("settings.taskSound.title")} subtitle={t("settings.taskSound.description")}>
      <Switch
        checked={enabled}
        aria-label={t("settings.taskSound.title")}
        onClick={() => setTaskSound(!enabled)}
      />
    </SettingRow>
  );
}

export function ActionSoundsRow() {
  const enabled = useActionSounds();
  return (
    <SettingRow title={t("settings.soundFeedback.title")} subtitle={t("settings.soundFeedback.description")}>
      <Switch
        checked={enabled}
        aria-label={t("settings.soundFeedback.title")}
        onClick={() => setActionSounds(!enabled)}
      />
    </SettingRow>
  );
}
