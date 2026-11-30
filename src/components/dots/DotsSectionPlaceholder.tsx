import { useContext, type ReactNode } from "react";
import { Cloud, MonitorSmartphone } from "lucide-react";

import { t } from "@/lib/i18n";
import { DotsShellContext, type DotsSection } from "./dots-config";

/**
 * The honest empty page for a dots section whose surface has not landed yet:
 * it names the section, says a connected computer (or Whilo Cloud) is what
 * fills it, and offers the two real ways to get one. Never a dead panel.
 */
export function dotsSectionPlaceholder(section: DotsSection): () => ReactNode {
  function DotsSectionPlaceholder() {
    const shell = useContext(DotsShellContext);
    const label = t(section.labelKey);
    return (
      <div className="dots-placeholder" data-dots-placeholder={section.id}>
        <div className="dots-placeholder-card">
          <span className="dots-placeholder-icon" aria-hidden="true">
            <section.icon size={22} strokeWidth={1.5} />
          </span>
          <h1 className="dots-placeholder-title">{label}</h1>
          <p className="dots-placeholder-body">{t("dots.shell.placeholder.body", { section: label })}</p>
          {shell && (
            <div className="dots-placeholder-actions">
              <button type="button" className="dots-btn dots-btn-primary" onClick={shell.onConnectComputer}>
                <MonitorSmartphone size={15} strokeWidth={1.75} aria-hidden="true" />
                {t("dots.shell.connect")}
              </button>
              <button type="button" className="dots-btn" onClick={shell.onBuyCloud}>
                <Cloud size={15} strokeWidth={1.75} aria-hidden="true" />
                {t("dots.shell.buyCloud")}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }
  DotsSectionPlaceholder.displayName = `DotsPlaceholder(${section.id})`;
  return DotsSectionPlaceholder;
}
