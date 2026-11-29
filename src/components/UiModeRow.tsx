import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { applyUiMode, readUiMode, subscribeUiMode, type UiMode } from "@/lib/ui-mode";
import { SettingRow } from "./SettingsPrimitives";
import { useSyncExternalStore } from "react";

const MODES = [
  { id: "classic", label: "settings.uiMode.classic" },
  { id: "cloud", label: "settings.uiMode.cloud" },
] as const satisfies readonly { id: UiMode; label: string }[];

export function useUiMode(): UiMode {
  return useSyncExternalStore(subscribeUiMode, readUiMode, readUiMode);
}

export function UiModeRow({ simple = false }: { simple?: boolean }) {
  const mode = useUiMode();
  return (
    <SettingRow
      title={t("settings.uiMode.title")}
      subtitle={mode === "cloud" ? t("settings.uiMode.cloudNote") : t("settings.uiMode.subtitle")}
    >
      <div role="radiogroup" aria-label={t("settings.uiMode.title")} className={simple ? "inline-flex h-7 rounded-full bg-ink/[0.06] p-0.5" : "inline-flex rounded-full bg-inset p-0.5"}>
        {MODES.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="radio"
            aria-checked={mode === entry.id}
            onClick={() => applyUiMode(entry.id)}
            className={simple
              ? cn("h-6 rounded-full px-2.5 text-[13px] transition-colors", mode === entry.id ? "bg-ink/[0.12] text-ink" : "text-ink-secondary hover:text-ink")
              : cn("rounded-full px-3 py-1 text-[13px] font-medium transition-colors", mode === entry.id ? "bg-raised text-ink shadow-sm" : "text-ink-secondary hover:text-ink")}
          >
            {t(entry.label)}
          </button>
        ))}
      </div>
    </SettingRow>
  );
}
