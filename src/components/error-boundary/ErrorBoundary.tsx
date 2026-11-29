import { Component, type ReactNode } from "react";
import { TriangleAlert } from "lucide-react";

import { FEEDBACK_URL, openExternalLink } from "@/lib/app-links";
import { track } from "@/lib/analytics";
import { reportError } from "@/lib/error-report";
import { t } from "@/lib/i18n";

export interface ErrorBoundaryProps {
  children?: ReactNode;
  /** Names the failed part for assistive tech, e.g. "Computer panel". */
  label?: string;
  /** Runs once per caught error, for logging or telemetry. */
  onError?: (error: Error) => void;
  /** A change retries the panel: the boundary stays broken until this differs from the last failed render's. */
  resetKey?: unknown;
}

interface ErrorBoundaryState {
  error: Error | null;
  resetKey?: unknown;
}

// One panel's render or effect threw. Without a boundary here React unmounts the whole tree below the nearest
// one (PageBoundary at the root), so a single broken panel took the app down with it. The fallback keeps the
// panel's slot and lets the person retry it or report it without reloading the page.
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): Pick<ErrorBoundaryState, "error"> {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  static getDerivedStateFromProps(props: ErrorBoundaryProps, state: ErrorBoundaryState): ErrorBoundaryState | null {
    if (state.resetKey !== props.resetKey) return { error: null, resetKey: props.resetKey };
    return null;
  }

  componentDidCatch(error: Error) {
    console.error("ErrorBoundary caught:", error);
    track("error_boundary_caught", { boundary: this.props.label ?? "panel" });
    reportError(error, { where: `boundary:${this.props.label ?? "panel"}`, handled: true });
    this.props.onError?.(error);
  }

  private retry = () => this.setState({ error: null });

  private report = () => {
    void openExternalLink(FEEDBACK_URL).catch(() => {});
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div role="alert" aria-label={this.props.label} className="flex h-full min-h-48 flex-col items-center justify-center gap-3 p-6 text-center">
        <TriangleAlert size={28} className="shrink-0 text-ink-tertiary" aria-hidden="true" />
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-ink">{t("eb.panelError.title")}</h2>
          <p className="text-xs text-ink-secondary">{t("eb.panelError.body")}</p>
          <p className="max-w-md break-words pt-1 text-[11px] text-ink-tertiary">{error.message}</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="ui-button ui-button-primary" onClick={this.retry}>
            {t("eb.panelError.retry")}
          </button>
          <button type="button" className="ui-button" onClick={this.report}>
            {t("eb.panelError.report")}
          </button>
        </div>
      </div>
    );
  }
}
