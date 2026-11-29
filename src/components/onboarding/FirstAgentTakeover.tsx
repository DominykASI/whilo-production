import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { BotAvatar, MausAvatar } from "@/components/Avatar";
import { usePrefersReducedMotion } from "@/components/mascot-clock";
import { useStore, type Bot } from "@/state/store";
import { readyBotCopy, type ReadyBot } from "@/lib/ready-bots";
import { emailGateDone, track } from "@/lib/analytics";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { welcomeDue, welcomeOnScreen, type WelcomeViewer } from "@/lib/onboarding";
import { BOT_PROFILE_LIMITS } from "../../../shared/bot-profile";
import { useShowThreads } from "@/lib/thread-preferences";
import { createReadyBot } from "./create-ready-bot";
import {
  dismissTakeoverForSession, featuredTemplate, finishTakeover, onboardingSegment, takeoverDue, takeoverHiddenNow,
  takeoverTemplates,
} from "./first-agent";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** First run's last screen for a place with zero pets: name one, pick a starter, meet it. Mount next to
 * `<WelcomeGate>` inside `StoreProvider` in App.tsx's `Application`; `viewer` is the same `useWelcomeViewer()`
 * result WelcomeGate gets, so the takeover never races the welcome flow. */
export function FirstAgentTakeover({ viewer }: { viewer: WelcomeViewer | null }) {
  const { state, dispatch } = useStore();
  const showThreads = useShowThreads();
  const reduced = usePrefersReducedMotion();
  const remoteClient = window.ogb?.remoteClient?.active === true;
  const [hidden, setHidden] = useState(() => takeoverHiddenNow());
  const [step, setStep] = useState<"name" | "pick" | "meet">("name");
  const [segment] = useState(onboardingSegment);
  const templates = useMemo(() => takeoverTemplates(segment), [segment]);
  const featured = featuredTemplate(segment);
  const [name, setName] = useState(featured.name);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState<ReadyBot["id"] | null>(null);
  const [error, setError] = useState("");
  const [chosen, setChosen] = useState<ReadyBot | null>(null);
  const [created, setCreated] = useState<Bot | null>(null);
  const root = useRef<HTMLDivElement>(null);

  const visibleBots = state.bots.filter((bot) => !bot.hidden).length;
  const welcomePending = !viewer || welcomeDue(state.config, {
    remoteClient, legacyDone: emailGateDone(),
    hosted: viewer?.hosted, canSave: viewer?.canSave, cloudHome: viewer?.cloudHome,
  });
  const due = takeoverDue({
    connected: state.connected,
    hydrated: state.hydrated === true,
    bots: visibleBots,
    groups: state.groups.length,
    remoteClient,
    welcomeOpen: state.welcomeOpen,
    welcomeShowing: welcomeOnScreen(),
    welcomePending,
    appSettingsOpen: state.appSettingsOpen,
    touring: state.tourOpen === true,
    dismissed: hidden,
  });

  useEffect(() => {
    if (due && !created) track("first_agent_takeover", { step });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [due, step, created]);

  useEffect(() => {
    if (!due && !created) return;
    root.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, due, created]);

  if ((!due && !created) || !viewer) return null;

  const later = () => {
    dismissTakeoverForSession();
    setHidden(true);
  };
  const finish = () => {
    finishTakeover();
    setHidden(true);
    if (created) dispatch({ type: "select", id: created.id });
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      if (step === "meet") finish();
      else later();
      return;
    }
    if (event.key !== "Tab" || !root.current) return;
    const focusable = Array.from(root.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.getClientRects().length > 0);
    if (!focusable.length) return;
    const first = focusable[0]!;
    const last = focusable[focusable.length - 1]!;
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };

  const choose = async (ready: ReadyBot) => {
    if (busy) return;
    setBusy(ready.id);
    setError("");
    const petName = touched ? name.trim() : ready.name;
    try {
      const bot = await createReadyBot(ready, petName, dispatch, showThreads);
      setChosen(ready);
      setCreated(bot);
      setStep("meet");
    } catch (cause) {
      setError(t("tk.error", { name: ready.name, error: cause instanceof Error ? cause.message : String(cause) }));
    } finally {
      setBusy(null);
    }
  };

  const copy = chosen ? readyBotCopy(chosen) : null;
  const meetName = created?.name ?? name;

  return (
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-labelledby="first-agent-title"
      tabIndex={-1}
      onKeyDown={onKeyDown}
      data-first-agent-takeover={step}
      className="welcome-screen fixed inset-0 z-50 flex flex-col overflow-y-auto bg-app outline-none"
    >
      <div className="mx-auto flex w-full max-w-[680px] flex-1 flex-col justify-center gap-6 px-6 py-10">
        {step === "name" && (
          <section key="name" className="animate-rise flex flex-col items-center gap-5 text-center">
            <MausAvatar color="chrome" size={72} state="idle" animated={!reduced} label={meetName} />
            <div className="flex flex-col gap-2">
              <h1 id="first-agent-title" className="text-[26px] font-semibold tracking-[-0.02em] text-ink [text-wrap:balance]">
                {t("tk.title")}
              </h1>
              <p className="text-[14px] leading-relaxed text-ink-secondary [text-wrap:pretty]">{t("tk.intro")}</p>
            </div>
            <form
              className="flex w-full max-w-[360px] flex-col gap-3"
              onSubmit={(event) => { event.preventDefault(); if (name.trim()) setStep("pick"); }}
            >
              <label className="flex flex-col gap-1.5 text-left text-[13px] font-medium text-ink-secondary">
                {t("tk.name.label")}
                <input
                  value={name}
                  onChange={(event) => { setTouched(true); setName(event.target.value); }}
                  maxLength={BOT_PROFILE_LIMITS.name}
                  autoComplete="off"
                  className="h-11 rounded-xl border border-hairline/60 bg-card px-3.5 text-[15px] font-medium text-ink outline-none transition-colors focus:border-accent"
                />
              </label>
              <button type="submit" disabled={!name.trim()} data-primary=""
                className="ui-button ui-button-primary mt-1 inline-flex h-11 items-center justify-center gap-2 rounded-full px-6 text-[14px] font-medium">
                {t("tk.name.next")}<ArrowRight size={15} aria-hidden="true" />
              </button>
            </form>
            <button type="button" onClick={later} className="rounded-md px-2 py-1 text-[13px] text-ink-secondary transition-colors hover:text-ink motion-reduce:transition-none">
              {t("tk.later")}
            </button>
          </section>
        )}

        {step === "pick" && (
          <section key="pick" className="animate-rise flex flex-col gap-5" aria-labelledby="first-agent-title">
            <header className="flex flex-col gap-1.5 text-center">
              <h1 id="first-agent-title" className="text-[24px] font-semibold tracking-[-0.02em] text-ink [text-wrap:balance]">{t("tk.pick.title")}</h1>
              <p className="text-[14px] leading-relaxed text-ink-secondary [text-wrap:pretty]">{t("tk.pick.sub", { name: touched ? name.trim() : featured.name })}</p>
            </header>
            <div className="grid grid-cols-1 gap-3 @lg:grid-cols-2">
              {templates.map((ready) => {
                const petCopy = readyBotCopy(ready);
                const making = busy === ready.id;
                return (
                  <button
                    key={ready.id}
                    type="button"
                    data-takeover-template={ready.id}
                    disabled={busy !== null}
                    onClick={() => void choose(ready)}
                    className={cn("group flex min-w-0 flex-col gap-2 rounded-2xl border border-hairline/50 bg-card/60 p-4 text-left transition-colors hover:border-accent/60 hover:bg-card disabled:opacity-60",
                      "focus-visible:outline-2 focus-visible:outline-accent")}
                  >
                    <span className="flex items-center gap-3">
                      <MausAvatar color={ready.look.color} bodyId={ready.look.mascotBody} size={40} animated={false} label={ready.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-medium text-ink">{ready.name}</span>
                        <span className="block truncate text-[12px] text-ink-secondary">{petCopy.title}</span>
                      </span>
                      {making
                        ? <Loader2 size={15} className="shrink-0 animate-spin text-ink-tertiary" aria-hidden="true" />
                        : <ArrowRight size={15} className="shrink-0 text-ink-tertiary transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />}
                    </span>
                    <span className="text-[13px] leading-snug text-ink-secondary [text-wrap:pretty]">{petCopy.description}</span>
                    <span className="text-[12px] italic leading-snug text-ink-tertiary [text-wrap:pretty]">{t("tk.pick.try")}{petCopy.tryAsking}</span>
                  </button>
                );
              })}
            </div>
            {error && <p role="alert" className="text-center text-[13px] text-danger">{error}</p>}
            <div className="flex items-center justify-center gap-4">
              <button type="button" onClick={() => setStep("name")} className="rounded-md px-2 py-1 text-[13px] font-medium text-ink-secondary transition-colors hover:text-ink motion-reduce:transition-none">
                {t("onboarding.back")}
              </button>
              <button type="button" onClick={later} className="rounded-md px-2 py-1 text-[13px] text-ink-secondary transition-colors hover:text-ink motion-reduce:transition-none">
                {t("tk.later")}
              </button>
            </div>
          </section>
        )}

        {step === "meet" && created && (
          <section key="meet" className="animate-rise flex flex-col items-center gap-5 text-center" aria-labelledby="first-agent-title">
            <BotAvatar bot={created} size={96} motion="arrive" animated={!reduced} />
            <div className="flex flex-col gap-2">
              <h1 id="first-agent-title" className="text-[26px] font-semibold tracking-[-0.02em] text-ink [text-wrap:balance]">
                {t("tk.meet.title", { name: meetName })}
              </h1>
              <p className="text-[14px] leading-relaxed text-ink-secondary [text-wrap:pretty]">{t("tk.meet.sub")}</p>
            </div>
            {copy && (
              <button
                type="button"
                data-takeover-chip=""
                onClick={finish}
                className="max-w-[440px] rounded-full border border-hairline/60 bg-card px-4 py-2.5 text-[13px] leading-snug text-ink-secondary transition-colors hover:border-accent/60 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
              >
                <span className="mr-1.5 text-ink-tertiary">{t("tk.meet.try")}</span>{copy.tryAsking}
              </button>
            )}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button type="button" data-primary="" onClick={finish}
                className="ui-button ui-button-primary inline-flex h-11 items-center gap-2 rounded-full px-6 text-[14px] font-medium">
                {t("tk.meet.open", { name: meetName })}<ArrowRight size={15} aria-hidden="true" />
              </button>
              <button type="button" onClick={finish} className="rounded-md px-2 py-1.5 text-[13px] text-ink-secondary transition-colors hover:text-ink motion-reduce:transition-none">
                {t("tk.later")}
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
