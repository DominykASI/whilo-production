import { useRef, type KeyboardEvent } from "react";

import { t } from "@/lib/i18n";
import type { DotsSection, DotsSectionId } from "./dots-config";

export interface DotsSectionNavProps {
  sections: readonly DotsSection[];
  activeId: DotsSectionId;
  onSelect: (id: DotsSectionId) => void;
}

/**
 * The dots section list: every openbot.run page as a labelled row beside the
 * icon rail. Roving tabindex — Tab lands on the open section, arrows walk the
 * list and move the selection with focus, Home/End jump. `aria-current`
 * marks the page on screen.
 */
export function DotsSectionNav({ sections, activeId, onSelect }: DotsSectionNavProps) {
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const index = sections.findIndex((section) => section.id === activeId);
    let next = -1;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") next = (index + 1) % sections.length;
    else if (event.key === "ArrowUp" || event.key === "ArrowLeft") next = (index - 1 + sections.length) % sections.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = sections.length - 1;
    if (next < 0) return;
    event.preventDefault();
    const section = sections[next];
    if (!section) return;
    buttons.current[next]?.focus();
    onSelect(section.id);
  };

  return (
    <nav className="dots-sections" aria-label={t("dots.shell.nav.label")} data-dots-sections>
      <div className="dots-sections-head">
        <span className="dots-sections-title">{t("dots.theme.name")}</span>
      </div>
      <ul className="dots-sections-list" onKeyDown={onKeyDown}>
        {sections.map((section, index) => {
          const active = section.id === activeId;
          const Icon = section.icon;
          return (
            <li key={section.id}>
              <button
                ref={(element) => {
                  buttons.current[index] = element;
                }}
                type="button"
                className="dots-section"
                data-active={active ? "" : undefined}
                aria-current={active ? "page" : undefined}
                tabIndex={active ? 0 : -1}
                onClick={() => onSelect(section.id)}
              >
                <Icon size={17} strokeWidth={1.75} aria-hidden="true" className="dots-section-icon" />
                <span className="dots-section-label">{t(section.labelKey)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
