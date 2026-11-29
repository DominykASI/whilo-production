import { Keyboard } from "lucide-react";

import { t } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { useStore } from "@/state/store";

export interface ShortcutsHelpButtonProps {
  className?: string;
}

/** Opens the keyboard shortcuts overlay (`state.shortcutsOpen` → `KeyboardShortcutsModal` in App). */
export function ShortcutsHelpButton({ className }: ShortcutsHelpButtonProps) {
  const { dispatch } = useStore();
  return (
    <button
      type="button"
      onClick={() => dispatch({ type: "toggleShortcuts", open: true })}
      aria-label={t("kb.help.openShortcuts")}
      title={t("kb.help.openShortcuts")}
      className={cn("rounded-lg p-1.5 text-ink-secondary hover:bg-raised hover:text-ink", className)}
    >
      <Keyboard size={16} />
    </button>
  );
}
