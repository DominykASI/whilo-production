import { useEffect, useMemo, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";
import { playDoneChime } from "@/lib/task-sounds";
import { useChiefStepOpen } from "@/lib/default-bot";
import { useStore } from "@/state/store";
import { readOnboardingSegment } from "./segment";

const STORAGE_KEY = "whilo-onboarding-checklist";

interface ChecklistSaved {
  dismissed?: boolean;
  manual?: string[];
}

function readSaved(): ChecklistSaved {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== "object") return {};
    const record = parsed as ChecklistSaved;
    return {
      ...(record.dismissed === true ? { dismissed: true } : {}),
      ...(Array.isArray(record.manual) ? { manual: record.manual.filter((id): id is string => typeof id === "string") } : {}),
    };
  } catch {
    return {};
  }
}

function writeSaved(patch: ChecklistSaved): void {
  try {
    const current = readSaved();
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...current, ...patch }));
  } catch {
  }
}

interface ChecklistContext {
  bots: NonNullable<ReturnType<typeof useStore>["state"]["bots"]>;
  config: ReturnType<typeof useStore>["state"]["config"];
}

interface ChecklistStep {
  id: string;
  title: LocaleKey;
  hint: LocaleKey;
  done: (context: ChecklistContext) => boolean;
}

const hasReply = (bots: ChecklistContext["bots"]) =>
  bots.some((bot) => !bot.hidden && bot.messages.some((message) => message.role === "bot"));

const STEPS: readonly ChecklistStep[] = [
  {
    id: "focus",
    title: "obf.check.focus",
    hint: "obf.check.focus.hint",
    done: () => readOnboardingSegment() !== null,
  },
  {
    id: "pet",
    title: "obf.check.pet",
    hint: "obf.check.pet.hint",
    done: ({ bots }) =>
      bots.some((bot) => !bot.hidden && (bot.welcomed === true || bot.chiefOfStaff === true || bot.messages.length > 0)) ||
      bots.filter((bot) => !bot.hidden).length > 1,
  },
  {
    id: "task",
    title: "obf.check.task",
    hint: "obf.check.task.hint",
    done: ({ bots }) => hasReply(bots),
  },
  {
    id: "channel",
    title: "obf.check.channel",
    hint: "obf.check.channel.hint",
    done: ({ bots }) =>
      bots.some(
        (bot) =>
          !bot.hidden &&
          (bot.composio === true ||
            (bot.mcpServers?.length ?? 0) > 0 ||
            Object.keys(bot.connectorTools ?? {}).length > 0 ||
            Object.keys(bot.connectorScopes?.apps ?? {}).length > 0),
      ),
  },
  {
    id: "share",
    title: "obf.check.share",
    hint: "obf.check.share.hint",
    done: ({ bots, config }) => Boolean(config?.team) || bots.some((bot) => !bot.hidden && Boolean(bot.visibility)),
  },
];

/** The post-welcome checklist: five steps in value order, the first already done for anyone who saw the fork
 * (20% endowed progress). Auto-detects what it can; a step the person finished another way can be marked by hand.
 * Dismissed state and manual marks live in `whilo-onboarding-checklist`. */
export function OnboardingChecklist({ duringOnboarding = false }: { duringOnboarding?: boolean }) {
  const { state } = useStore();
  const [saved, setSaved] = useState<ChecklistSaved>(readSaved);
  const celebrated = useRef(false);
  const chiefStep = useChiefStepOpen();

  const context = useMemo<ChecklistContext>(
    () => ({ bots: state.bots ?? [], config: state.config }),
    [state.bots, state.config],
  );
  const manual = useMemo(() => new Set(saved.manual ?? []), [saved.manual]);
  const status = useMemo(
    () => STEPS.map((step) => {
      const auto = step.done(context);
      return { step, auto, done: auto || manual.has(step.id) };
    }),
    [context, manual],
  );
  const doneCount = status.filter((entry) => entry.done).length;
  const allDone = doneCount === STEPS.length;

  useEffect(() => {
    if (!allDone || celebrated.current) return;
    celebrated.current = true;
    playDoneChime();
  }, [allDone]);

  const remote = window.ogb?.remoteClient?.active === true;
  // Inside the welcome (`duringOnboarding`) it may show over the Chief step, the post-fork screen; everywhere else it
  // waits for the onboarding record to be done, so it never covers the welcome itself.
  const visible = Boolean(state.config?.onboarding?.completedAt) || (duringOnboarding && chiefStep);
  if (remote || state.welcomeOpen || state.tourOpen || !visible || saved.dismissed === true) {
    return null;
  }

  const toggle = (id: string) => {
    const next = manual.has(id) ? (saved.manual ?? []).filter((entry) => entry !== id) : [...(saved.manual ?? []), id];
    const patch = { manual: next };
    writeSaved(patch);
    setSaved((current) => ({ ...current, ...patch }));
  };

  const dismiss = () => {
    writeSaved({ dismissed: true });
    setSaved((current) => ({ ...current, dismissed: true }));
  };

  return (
    <aside
      aria-label={t("obf.check.title")}
      className="fixed bottom-4 right-4 z-40 w-[300px] max-w-[calc(100vw-2rem)] rounded-2xl border border-hairline/50 bg-panel p-4 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.6)]"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-[14px] font-semibold text-ink">{t("obf.check.title")}</h2>
        <button
          type="button"
          onClick={dismiss}
          aria-label={t("common.close")}
          className="flex size-6 shrink-0 items-center justify-center rounded-md text-ink-tertiary transition-colors hover:bg-control hover:text-ink"
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={STEPS.length}
        aria-valuenow={doneCount}
        aria-label={t("obf.check.title")}
        className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink/10"
      >
        <div
          className="h-full rounded-full bg-ink transition-[width] duration-300"
          style={{ width: `${(doneCount / STEPS.length) * 100}%` }}
        />
      </div>
      <ul className="mt-3 flex flex-col gap-1">
        {status.map(({ step, auto, done }) => {
          const row = (
            <>
              <span
                aria-hidden="true"
                className={cn(
                  "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border",
                  done ? "border-ink bg-ink text-app" : "border-ink/30 text-transparent",
                )}
              >
                <Check size={10} strokeWidth={3} />
              </span>
              <span className="min-w-0 flex-1 text-left">
                <span className={cn("block text-[13px] leading-[18px]", done ? "text-ink-secondary" : "text-ink")}>{t(step.title)}</span>
                {!done && <span className="block text-[12px] leading-4 text-ink-tertiary">{t(step.hint)}</span>}
              </span>
              {!done && !auto && (
                <span className="shrink-0 text-[11px] text-ink-tertiary opacity-0 transition-opacity group-hover:opacity-100">
                  {t("obf.check.markDone")}
                </span>
              )}
            </>
          );
          return (
            <li key={step.id}>
              {auto ? (
                <div className="group flex items-start gap-2.5 rounded-lg px-1.5 py-1.5">{row}</div>
              ) : (
                <button
                  type="button"
                  onClick={() => toggle(step.id)}
                  aria-pressed={done}
                  className="group flex w-full items-start gap-2.5 rounded-lg px-1.5 py-1.5 text-left transition-colors hover:bg-control/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink/60"
                >
                  {row}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {allDone && <p className="mt-2.5 text-[13px] leading-[18px] text-ink-secondary">{t("obf.check.done")}</p>}
    </aside>
  );
}
