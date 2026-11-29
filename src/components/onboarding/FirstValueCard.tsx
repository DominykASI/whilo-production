import { useEffect, useRef, useState } from "react";
import { Share2, X } from "lucide-react";
import { BotAvatar } from "@/components/Avatar";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";
import { renderShareCard } from "@/lib/share-card";
import { playDoneChime } from "@/lib/task-sounds";
import { useStore } from "@/state/store";
import { firstValueStage } from "./first-value";
import { readOnboardingPet, readOnboardingSegment } from "./segment";

const STORAGE_KEY = "whilo-first-value";

interface FirstValueSaved {
  task?: "sent" | "dismissed";
  done?: "shared" | "dismissed";
}

function readSaved(): FirstValueSaved {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== "object") return {};
    const record = parsed as FirstValueSaved;
    return {
      ...(record.task === "sent" || record.task === "dismissed" ? { task: record.task } : {}),
      ...(record.done === "shared" || record.done === "dismissed" ? { done: record.done } : {}),
    };
  } catch {
    return {};
  }
}

function writeSaved(patch: FirstValueSaved): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...readSaved(), ...patch }));
  } catch {
  }
}

/** The conversion moment after the fork's one-click pet: a guided first task for the segment, then — once the pet
 * has really answered — a completion chime and a shareable card. Shows only for the pet the fork created, only after
 * onboarding is done, and each stage is dismissible once (`whilo-first-value`). */
export function FirstValueCard() {
  const { state, dispatch } = useStore();
  const [saved, setSaved] = useState<FirstValueSaved>(readSaved);
  const [shareError, setShareError] = useState(false);
  const [sharing, setSharing] = useState(false);
  const chimed = useRef<string | null>(null);

  const segment = readOnboardingSegment();
  const petId = readOnboardingPet();
  const bot = petId ? state.bots.find((candidate) => candidate.id === petId && !candidate.hidden) : undefined;
  const forked = segment === "work" || segment === "personal" ? segment : null;
  // A reply already on its way means the task stage has nothing left to offer.
  const stage = bot && forked ? firstValueStage(bot, { taskDone: saved.task !== undefined, doneSeen: saved.done !== undefined }) : null;
  const allowed = Boolean(bot && forked && stage !== null
    && (stage === "done" || !bot.busy)
    && window.ogb?.remoteClient?.active !== true
    && state.config?.onboarding?.completedAt
    && !state.welcomeOpen && !state.tourOpen);

  useEffect(() => {
    if (!allowed || stage !== "done" || !bot || chimed.current === bot.id) return;
    chimed.current = bot.id;
    playDoneChime();
  }, [allowed, stage, bot]);

  if (!allowed || !bot || !forked || stage === null) return null;

  const mark = (patch: FirstValueSaved) => {
    writeSaved(patch);
    setSaved((current) => ({ ...current, ...patch }));
  };

  const sendTask = () => {
    const prompt = t(`ob.fv.task.${forked}` as LocaleKey);
    dispatch({ type: "send", botId: bot.id, text: prompt, threadId: bot.threadId });
    mark({ task: "sent" });
  };

  const share = async () => {
    if (sharing) return;
    setSharing(true);
    setShareError(false);
    try {
      const blob = await renderShareCard({ name: bot.name, tagline: bot.description, avatarUrl: bot.avatarUrl });
      const file = new File([blob], `${bot.name.trim().toLowerCase().replace(/\s+/g, "-") || "pet"}-first-win.png`, { type: "image/png" });
      if (typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = file.name;
        link.click();
        URL.revokeObjectURL(url);
      }
      mark({ done: "shared" });
    } catch {
      setShareError(true);
    } finally {
      setSharing(false);
    }
  };

  return (
    <aside
      aria-label={t("ob.fv.title")}
      data-first-value={stage}
      className="fixed bottom-24 left-1/2 z-40 flex w-[min(400px,calc(100vw-2rem))] -translate-x-1/2 flex-col gap-3 rounded-2xl border border-hairline/50 bg-panel p-4 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.6)]"
    >
      <div className="flex items-start gap-3">
        <BotAvatar bot={bot} size={40} animated={false} />
        <div className="min-w-0 flex-1">
          <h2 className="text-[14px] font-semibold leading-5 text-ink">
            {stage === "task" ? t("ob.fv.task.title") : t("ob.fv.done.title")}
          </h2>
          <p className="mt-0.5 text-[13px] leading-[18px] text-ink-secondary">
            {stage === "task" ? t("ob.fv.task.body", { name: bot.name }) : t("ob.fv.done.body", { name: bot.name })}
          </p>
        </div>
        <button
          type="button"
          aria-label={t("common.close")}
          onClick={() => mark(stage === "task" ? { task: "dismissed" } : { done: "dismissed" })}
          className="flex size-6 shrink-0 items-center justify-center rounded-md text-ink-tertiary transition-colors hover:bg-control hover:text-ink"
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>
      {stage === "task" ? (
        <>
          <p className="rounded-xl border border-hairline/50 bg-inset px-3.5 py-2.5 text-[13px] leading-[18px] text-ink [text-wrap:pretty]">
            {t(`ob.fv.task.${forked}` as LocaleKey)}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-primary=""
              onClick={sendTask}
              className="ui-button ui-button-pill ui-button-primary"
            >
              {t("ob.fv.send")}
            </button>
            <button
              type="button"
              onClick={() => mark({ task: "dismissed" })}
              className="rounded px-2 py-1.5 text-[13px] text-ink-secondary transition-colors hover:text-ink"
            >
              {t("ob.fv.notNow")}
            </button>
          </div>
        </>
      ) : (
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-primary=""
            disabled={sharing}
            onClick={() => void share()}
            className={cn("ui-button ui-button-pill ui-button-primary", sharing && "opacity-60")}
          >
            <Share2 size={14} aria-hidden="true" />
            {t("ob.fv.share")}
          </button>
          <button
            type="button"
            onClick={() => mark({ done: "dismissed" })}
            className="rounded px-2 py-1.5 text-[13px] text-ink-secondary transition-colors hover:text-ink"
          >
            {t("common.close")}
          </button>
        </div>
      )}
      {shareError && <p role="alert" className="text-[12px] leading-4 text-danger">{t("ob.fv.shareFailed")}</p>}
    </aside>
  );
}
