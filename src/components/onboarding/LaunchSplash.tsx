import { useCallback, useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { MausAvatar } from "@/components/Avatar";
import { usePrefersReducedMotion } from "@/components/mascot-clock";
import { brand, productName } from "@/lib/brand";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { MausColor } from "@/lib/mascot";

/** The branded cold-start moment: gone as soon as `ready` lands after MIN_MS, and never later than MAX_MS.
 * A click, a tap or any key ends it sooner; reduced motion shortens both bounds and stills the dots. */
const MIN_MS = 1200;
const MAX_MS = 2000;
const REDUCED_MIN_MS = 400;
const REDUCED_MAX_MS = 800;
const FADE_MS = 160;

const SILHOUETTES: { color: MausColor; bodyId: "cursor" | "squircle" | "diamond" }[] = [
  { color: "green", bodyId: "cursor" },
  { color: "blue", bodyId: "squircle" },
  { color: "purple", bodyId: "diamond" },
];

type Phase = "in" | "ready" | "out" | "gone";

export function LaunchSplash({ ready, onDone }: { ready: boolean; onDone?: () => void }) {
  const reduced = usePrefersReducedMotion();
  const [phase, setPhase] = useState<Phase>("in");
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const finish = useCallback(() => {
    if (phaseRef.current === "out" || phaseRef.current === "gone") return;
    setPhase("out");
    window.setTimeout(() => {
      onDoneRef.current?.();
      setPhase("gone");
    }, FADE_MS);
  }, []);

  useEffect(() => {
    const min = reduced ? REDUCED_MIN_MS : MIN_MS;
    const deadline = performance.now() + (reduced ? REDUCED_MAX_MS : MAX_MS);
    const started = performance.now();
    let timer = 0;
    const tick = () => {
      if (phaseRef.current !== "in") return;
      if (readyRef.current && performance.now() - started >= min) {
        // A beat of "ready" before the fade, so the check reads as an answer, not a flicker.
        setPhase("ready");
        timer = window.setTimeout(finish, FADE_MS);
        return;
      }
      if (performance.now() >= deadline) { finish(); return; }
      timer = window.setTimeout(tick, 50);
    };
    timer = window.setTimeout(tick, Math.min(min, 50));
    const skip = () => finish();
    window.addEventListener("pointerdown", skip);
    window.addEventListener("keydown", skip);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", skip);
      window.removeEventListener("keydown", skip);
    };
  }, [reduced, finish]);

  if (phase === "gone") return null;
  const logo = brand().logo;
  const leaving = phase === "out";
  const status = phase === "ready" ? "sp.ready" : "sp.connecting";
  return (
    <div
      role="status"
      aria-label={t("sp.title")}
      data-launch-splash={phase}
      onPointerDown={finish}
      className={cn("fixed inset-0 z-[90] flex cursor-pointer flex-col items-center justify-center gap-5 bg-app transition-opacity duration-150 motion-reduce:transition-none",
        leaving && "pointer-events-none opacity-0")}
    >
      <span className="flex items-end" aria-hidden="true">
        {logo ? (
          <img src={logo} alt="" width={64} height={64} className="size-16 object-contain" />
        ) : (
          <MausAvatar color="chrome" size={64} state="idle" animated={!reduced} label={productName()} />
        )}
      </span>
      <span className="flex items-center gap-2.5" aria-hidden="true">
        {SILHOUETTES.map(({ color, bodyId }) => (
          <span key={bodyId} className="opacity-40 motion-reduce:opacity-30">
            <MausAvatar color={color} bodyId={bodyId} size={26} state="idle" animated={!reduced} />
          </span>
        ))}
      </span>
      <p className="text-[15px] font-medium tracking-[-0.01em] text-ink">{productName()}</p>
      <div className="flex h-4 items-center justify-center gap-1.5" aria-hidden="true">
        {phase === "ready" ? (
          <Check size={15} strokeWidth={2.5} className="check-in text-success" />
        ) : (
          [0, 1, 2].map((dot) => (
            <span key={dot} className={cn("size-1.5 rounded-full bg-ink-tertiary", !reduced && "animate-pulse")}
              style={reduced ? undefined : { animationDelay: `${dot * 160}ms` }} />
          ))
        )}
      </div>
      <p className="text-[12px] text-ink-tertiary">{t(status)}</p>
    </div>
  );
}
