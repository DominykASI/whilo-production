import type { CloudBackend } from "../../shared/wire";
import { cn } from "@/lib/cn";
import { useStore } from "@/state/store";
import { t } from "@/lib/i18n";

type CloudChoice = "cloud" | "vps";

const CHOICES: readonly CloudChoice[] = ["cloud", "vps"];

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
  const choice: CloudChoice = value === "vps" ? "vps" : "cloud";
  const description = choice === "vps"
    ? (compact ? t("botAccess.cloud.vpsDescription") : t("botAccess.cloud.vpsAutoDescription"))
    : (compact ? t("botAccess.cloud.hostedDescription") : t("botAccess.cloud.hostedBackendDescription"));
  const label = (next: CloudChoice) => next === "vps" ? t("botAccess.cloud.selfHostedVps") : t("botAccess.cloud.whiloCloud");
  const select = (next: CloudChoice) => {
    if (next === choice) return;
    onChange(next === "vps" ? "vps" : state.config?.daytona?.configured ? "daytona" : "box");
  };
  return (
    <div className="mt-3 rounded-lg bg-inset p-3">
      <div className="text-[12px] font-medium text-ink">{compact ? t("botAccess.cloud.provider") : t("botAccess.cloud.backend")}</div>
      <div className="mt-0.5 text-[12px] text-ink-secondary">{description}</div>
      <div className="mt-2 flex overflow-hidden rounded-lg border border-hairline/40">
        {CHOICES.map((next, i) => (
          <button
            key={next}
            onClick={() => select(next)}
            className={cn(
              "flex-1 py-1.5 text-[12px]",
              i > 0 && "border-l border-hairline/40",
              choice === next ? "bg-raised text-ink" : "text-ink-secondary hover:bg-raised/60 hover:text-ink",
            )}
          >
            {label(next)}
          </button>
        ))}
      </div>
    </div>
  );
}
