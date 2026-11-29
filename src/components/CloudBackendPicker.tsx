import type { CloudBackend } from "../../shared/wire";
import { cn } from "@/lib/cn";
import { useStore } from "@/state/store";
import { t } from "@/lib/i18n";

const BACKENDS: readonly CloudBackend[] = ["box", "daytona", "vps"];

export function CloudBackendPicker({
  value,
  compact = false,
  onChange,
}: {
  value: CloudBackend;
  compact?: boolean;
  onChange: (backend: CloudBackend) => void;
}) {
  const { state } = useStore();
  if (state.config?.cloudHome) return null;
  const description = value === "vps"
    ? (compact ? t("botAccess.cloud.vpsDescription") : t("botAccess.cloud.vpsAutoDescription"))
    : value === "daytona"
      ? (compact ? t("botAccess.cloud.daytonaDescription") : t("botAccess.cloud.daytonaAutoDescription"))
      : (compact ? t("botAccess.cloud.hostedDescription") : t("botAccess.cloud.hostedBackendDescription"));
  const label = (backend: CloudBackend) =>
    backend === "vps" ? t("botAccess.cloud.selfHostedVps") : backend === "daytona" ? t("botAccess.cloud.daytona") : t("botAccess.cloud.boat");
  return (
    <div className="mt-3 rounded-lg bg-inset p-3">
      <div className="text-[12px] font-medium text-ink">{compact ? t("botAccess.cloud.provider") : t("botAccess.cloud.backend")}</div>
      <div className="mt-0.5 text-[12px] text-ink-secondary">{description}</div>
      <div className="mt-2 flex overflow-hidden rounded-lg border border-hairline/40">
        {BACKENDS.map((backend, i) => (
          <button
            key={backend}
            onClick={() => onChange(backend)}
            className={cn(
              "flex-1 py-1.5 text-[12px]",
              i > 0 && "border-l border-hairline/40",
              value === backend ? "bg-raised text-ink" : "text-ink-secondary hover:bg-raised/60 hover:text-ink",
            )}
          >
            {label(backend)}
          </button>
        ))}
      </div>
    </div>
  );
}
