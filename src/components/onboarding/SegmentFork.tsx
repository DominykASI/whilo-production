import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Briefcase, Home, Loader2, Plus } from "lucide-react";
import { MausAvatar } from "@/components/Avatar";
import { NewBotDialog } from "@/components/lazy-screens";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { readyBot, readyBotCopy } from "@/lib/ready-bots";
import { useShowThreads } from "@/lib/thread-preferences";
import { useStore } from "@/state/store";
import { featuredTemplate } from "./first-agent";
import { createReadyBot } from "./create-ready-bot";
import { readOnboardingSegment, saveOnboardingPet, saveOnboardingSegment } from "./segment";

const PICKS: Record<"work" | "personal", readonly string[]> = {
  work: ["growth", "inbox", "writer", "call-coach"],
  personal: ["life", "travel", "study", "plant-care"],
};

const CARD =
  "group flex min-w-0 flex-col items-start gap-3 rounded-2xl border border-hairline/50 bg-card p-5 text-left transition-colors hover:border-ink/30 hover:bg-control/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink/60";

function pickBots(segment: "work" | "personal") {
  return PICKS[segment].map((id) => readyBot(id)).filter((bot) => bot !== undefined);
}

/** The first run's fork, between meeting the app and meeting the Chief: one question (work or personal), then pets
 * ready for that answer. The segment's persona starter is created in one click; the other pets open the same New bot
 * editor the Templates gallery uses. `onDone` moves the flow on; `onLater` is the skip path. */
export function SegmentFork({ onDone, onLater }: { onDone: () => void; onLater: () => void }) {
  const { dispatch } = useStore();
  const showThreads = useShowThreads();
  const saved = readOnboardingSegment();
  const [segment, setSegment] = useState<"work" | "personal" | null>(saved === "work" || saved === "personal" ? saved : null);
  const [dialog, setDialog] = useState<{ readyBotId?: string } | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    root.current?.focus({ preventScroll: true });
  }, []);

  // The segment's persona starter, made in one click: no review screen, straight into its chat.
  const persona = segment ? featuredTemplate(segment) : undefined;
  const createPersona = async () => {
    if (!persona || creating) return;
    setCreating(true);
    setCreateError("");
    try {
      const bot = await createReadyBot(persona, persona.name, dispatch, showThreads);
      saveOnboardingPet(bot.id);
      onDone();
    } catch (cause) {
      setCreateError(t("obf.fork.createFailed", { name: persona.name, error: cause instanceof Error ? cause.message : String(cause) }));
    } finally {
      setCreating(false);
    }
  };

  const choose = (next: "work" | "personal") => {
    saveOnboardingSegment(next);
    setSegment(next);
  };

  const later = () => {
    if (!readOnboardingSegment()) saveOnboardingSegment("later");
    onLater();
  };

  return (
    <div
      ref={root}
      tabIndex={-1}
      className="relative flex h-full min-h-[600px] w-full flex-col items-center justify-center gap-8 overflow-y-auto px-6 pb-16 pt-10 text-center outline-none"
    >
      <div className="flex max-w-[520px] flex-col gap-2">
        <h2 className="text-[22px] font-normal leading-[28px] tracking-[-0.02em] text-ink">
          {segment ? t("obf.fork.pets.title") : t("obf.fork.title")}
        </h2>
        <p className="text-[14px] leading-[20px] text-ink-secondary">
          {segment ? t("obf.fork.pets.subtitle") : t("obf.fork.subtitle")}
        </p>
      </div>

      {!segment ? (
        <div className="grid w-full max-w-[620px] gap-3 sm:grid-cols-2">
          {(
            [
              { id: "work" as const, title: "obf.fork.work.title" as const, body: "obf.fork.work.body" as const, Icon: Briefcase },
              { id: "personal" as const, title: "obf.fork.personal.title" as const, body: "obf.fork.personal.body" as const, Icon: Home },
            ]
          ).map(({ id, title, body, Icon }) => (
            <button key={id} type="button" data-fork-segment={id} onClick={() => choose(id)} className={CARD}>
              <span className="flex size-9 items-center justify-center rounded-xl bg-ink/[0.05] text-ink">
                <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <span className="text-[15px] font-medium leading-5 text-ink">{t(title)}</span>
              <span className="text-[13px] leading-[18px] text-ink-secondary">{t(body)}</span>
            </button>
          ))}
        </div>
      ) : (
        <>
          <div className="grid w-full max-w-[760px] gap-3 sm:grid-cols-3">
            {pickBots(segment).map((bot) => {
              const copy = readyBotCopy(bot);
              return (
                <button
                  key={bot.id}
                  type="button"
                  data-fork-pet={bot.id}
                  onClick={() => setDialog({ readyBotId: bot.id })}
                  className={cn(CARD, "h-full")}
                >
                  <span className="flex items-center gap-2.5">
                    <MausAvatar color={bot.look.color} size={36} label={bot.name} animated={false} />
                    <span className="min-w-0 text-left">
                      <span className="block truncate text-[14px] font-medium leading-5 text-ink">{bot.name}</span>
                      <span className="block truncate text-[12px] leading-4 text-ink-tertiary">{copy.title}</span>
                    </span>
                  </span>
                  <span className="text-[13px] leading-[18px] text-ink-secondary">{copy.description}</span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {persona && (
              <button
                type="button"
                data-primary=""
                data-fork-create={persona.id}
                disabled={creating}
                onClick={() => void createPersona()}
                className="ui-button ui-button-pill ui-button-primary"
              >
                {creating ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : null}
                {t("obf.fork.create", { name: persona.name })}
                {!creating && <ArrowRight size={14} aria-hidden="true" />}
              </button>
            )}
            <button
              type="button"
              onClick={onDone}
              className="ui-button ui-button-pill"
            >
              {t("obf.fork.continue")}
            </button>
            <button
              type="button"
              onClick={() => setDialog({})}
              className="ui-button ui-button-pill"
            >
              <Plus size={14} aria-hidden="true" />
              {t("obf.fork.blank")}
            </button>
          </div>
          {createError && <p role="alert" className="text-[13px] text-danger">{createError}</p>}
        </>
      )}

      {!segment && (
        <button type="button" onClick={later} className="rounded text-[13px] text-ink-tertiary transition-colors hover:text-ink">
          {t("obf.fork.later")}
        </button>
      )}

      {dialog &&
        createPortal(
          <NewBotDialog
            readyBotId={dialog.readyBotId}
            onClose={() => setDialog(null)}
            onCreated={(bot) => {
              saveOnboardingPet(bot.id);
              setDialog(null);
              onDone();
            }}
          />,
          document.body,
        )}
    </div>
  );
}
