// The one empty state every list surface shares: it says what the surface is for, shows one concrete example and
// offers a single primary action. Callers own the copy (t()/whiloText) and the action wiring; this file owns only
// the layout, so every empty surface teaches the same way.
import { isValidElement, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/cn";

export interface EmptyStateAction {
  label: string;
  onClick: () => void;
  icon?: LucideIcon;
}

export interface EmptyStateExample {
  title: string;
  detail?: string;
}

export interface EmptyStateProps {
  /** A Lucide icon component or any rendered node; shown inside the tinted badge. */
  icon?: LucideIcon | ReactNode;
  title: string;
  /** One line that says what this surface does and why it is worth filling. */
  body?: string;
  /** A concrete example of what appears here, drawn as a muted preview card. */
  example?: EmptyStateExample;
  primaryAction?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
  className?: string;
}

function Badge({ icon }: { icon: LucideIcon | ReactNode }) {
  const glyph = isValidElement(icon)
    ? icon
    : (() => { const Icon = icon as LucideIcon; return <Icon className="h-6 w-6" strokeWidth={1.5} aria-hidden />; })();
  return (
    <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-hairline bg-card text-ink-secondary">
      {glyph}
    </span>
  );
}

export function EmptyState({ icon, title, body, example, primaryAction, secondaryAction, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center gap-3 px-6 py-14 text-center", className)}>
      {icon !== undefined && <Badge icon={icon} />}
      <div className="flex flex-col gap-1.5">
        <h2 className="text-base font-medium text-ink">{title}</h2>
        {body ? <p className="max-w-xs text-sm leading-relaxed text-ink-secondary">{body}</p> : null}
      </div>
      {example ? (
        <div className="mt-1 w-full max-w-xs rounded-xl border border-hairline/60 bg-inset px-4 py-3 text-left">
          <p className="truncate text-[13px] font-medium text-ink">{example.title}</p>
          {example.detail ? <p className="mt-0.5 truncate text-[12px] text-ink-secondary">{example.detail}</p> : null}
        </div>
      ) : null}
      {primaryAction || secondaryAction ? (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          {primaryAction ? (
            <button
              type="button"
              onClick={primaryAction.onClick}
              className="inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-ink transition-opacity hover:opacity-90"
            >
              {primaryAction.icon ? <primaryAction.icon className="h-3.5 w-3.5" aria-hidden /> : null}
              {primaryAction.label}
            </button>
          ) : null}
          {secondaryAction ? (
            <button
              type="button"
              onClick={secondaryAction.onClick}
              className="inline-flex items-center gap-1.5 rounded-full border border-hairline px-4 py-2 text-sm font-medium text-ink-secondary transition-colors hover:bg-raised hover:text-ink"
            >
              {secondaryAction.label}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
