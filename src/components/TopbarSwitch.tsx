import { Cloud, Sparkles, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { TopbarSurface } from "@/lib/topbar-surface";
import type { LocaleKey } from "@/locales";
import { useStore } from "@/state/store";

const OPTIONS: ReadonlyArray<{ surface: TopbarSurface; label: LocaleKey; Icon: LucideIcon }> = [
  { surface: "server-cloud", label: "app.surfaceCloudComputer", Icon: Cloud },
  { surface: "plans", label: "app.surfacePlans", Icon: Sparkles },
];

export function TopbarSwitch() {
  const { state, dispatch } = useStore();
  return (
    <div
      role="group"
      data-topbar-switch=""
      aria-label={t("app.surfaceSwitch")}
      className="flex h-9 shrink-0 items-center gap-1 border-b border-hairline bg-app px-4 max-md:pl-14"
    >
      {OPTIONS.map(({ surface, label, Icon }) => {
        const active = state.activeView === surface;
        return (
          <button
            key={surface}
            type="button"
            data-topbar-surface={surface}
            aria-pressed={active}
            onClick={() => dispatch({ type: "showSurface", surface })}
            className={cn(
              "flex h-7 items-center gap-1.5 rounded-xl px-2.5 text-[13px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent/60",
              active ? "bg-accent text-white" : "text-ink-secondary hover:bg-raised/50 hover:text-ink",
            )}
          >
            <Icon size={15} aria-hidden="true" className="shrink-0" />
            <span className="truncate">{t(label)}</span>
          </button>
        );
      })}
    </div>
  );
}
