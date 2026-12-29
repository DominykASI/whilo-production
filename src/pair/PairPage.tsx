import { useEffect, useState } from "react";
import { DesktopWorkspaceSwitcher } from "../components/DesktopWorkspaceSwitcher";
import { productName } from "../lib/brand";

import {
  defaultDeviceLabel,
  isConnected,
  newAttemptId,
  pairWithCode,
  readSessionState,
  reasonWorthShowing,
  startEmailSignIn,
  verifyEmailSignIn,
  type EnvironmentDescriptor,
  type SessionState,
} from "../lib/session";
import { pairedDestination } from "../lib/phone-pairing";
import { publicPath } from "../lib/base-path";
import { t } from "../lib/i18n";
import { GlassAuthCard, GlassField, GlassStatus, GlassSubmit, GlassTextButton } from "./GlassAuth";

/** Only the desktop app pairs from a link at once; a browser asks, so a sent link cannot sign it in unseen. */
export function pairsAutomatically(initialCode: string | null, desktop = typeof window !== "undefined" && Boolean(window.ogb?.workspaces)): boolean {
  return Boolean(initialCode) && desktop;
}

export function pairIntro({ mode, sent, email, cloudHome }: { mode: "email" | "code" | null; sent: boolean; email: string; cloudHome: boolean }): string {
  if (mode === "email") return sent ? t("pair.intro.emailSent", { email }) : t("pair.intro.email");
  if (cloudHome) return t("pair.intro.cloud", { app: productName(), open: t("cloudHome.connect"), section: t("settings.section.cloudAccount") });
  return t("pair.intro.code");
}

export function pairTitle(environment: EnvironmentDescriptor | null, mode: "email" | "code" | null): string {
  if (environment?.capabilities.cloudTeam) return environment.label;
  if (environment?.capabilities.cloudHome) return t("pair.myCloud");
  return t(mode === "email" ? "pair.signInTo" : "pair.connectTo", { name: environment?.label ?? t("pair.thisWhilo", { app: productName() }) });
}

export function PairPage({ initialCode, initialEmail = null, reason }: { initialCode: string | null; initialEmail?: string | null; reason?: string }) {
  const [code, setCode] = useState(initialCode ?? "");
  const [label, setLabel] = useState(defaultDeviceLabel());
  const [environment, setEnvironment] = useState<EnvironmentDescriptor | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attemptId, setAttemptId] = useState(() => newAttemptId());
  const [mode, setMode] = useState<"email" | "code" | null>(initialCode ? "code" : null);
  const [email, setEmail] = useState(initialEmail ?? "");
  const [otp, setOtp] = useState("");
  const [sent, setSent] = useState(false);
  const [opening, setOpening] = useState(() => pairsAutomatically(initialCode));

  useEffect(() => {
    if (!opening || !initialCode) return;
    let active = true;
    void pairWithCode({ code: initialCode, label, attemptId }).then((result) => {
      if (!active) return;
      if (result.ok) { location.replace(pairedDestination(location.search)); return; }
      setOpening(false);
      setError(result.error);
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void fetch("/.well-known/whilo/environment")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: EnvironmentDescriptor | null) => {
        setEnvironment(d);
        setMode((current) => current ?? (d?.capabilities.emailSignIn ? "email" : "code"));
      })
      .catch(() => {
        setEnvironment(null);
        setMode((current) => current ?? "code");
      });
    void readSessionState().then(setSession);
  }, []);

  const connected = isConnected(session);
  const emailOffered = environment?.capabilities.emailSignIn === true;
  const cloudHome = environment?.capabilities.cloudHome === true;

  async function submitCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await pairWithCode({ code, label, attemptId });
    setBusy(false);
    if (result.ok) {
      location.replace(pairedDestination(location.search));
      return;
    }
    setError(result.error);
  }

  async function submitEmail(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = sent ? await verifyEmailSignIn({ email, code: otp, label }) : await startEmailSignIn(email);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (sent) {
      location.replace(pairedDestination(location.search));
      return;
    }
    setSent(true);
  }

  function switchMode(next: "email" | "code") {
    setMode(next);
    setError(null);
  }

  const viewKey = opening ? "opening" : connected ? "connected" : mode === "email" ? (sent ? "otp" : "email") : "code";
  const titleText = pairTitle(environment, mode);
  const titleWords = titleText.split(" ");
  const titleNode = titleWords.length > 1
    ? <>{titleWords.slice(0, -1).join(" ")} <em>{titleWords[titleWords.length - 1]}</em></>
    : titleText;
  const subtitle = (
    <>
      {environment && !cloudHome ? `${t("pair.version", { version: environment.version, platform: environment.platform })} ` : ""}
      {pairIntro({ mode, sent, email, cloudHome })}
    </>
  );

  return (
    <main className="flex min-h-screen items-center justify-center bg-app px-6 text-ink">
      <div className="absolute left-3 top-12 max-w-[280px]"><DesktopWorkspaceSwitcher /></div>
      <GlassAuthCard viewKey={viewKey} title={titleNode} subtitle={subtitle}>
        {opening ? (
          <p role="status" className="vg-status">{cloudHome ? t("pair.openingCloud") : t("pair.connectingTo", { name: environment?.label ?? t("pair.thisWhilo") })}</p>
        ) : connected ? (
          <p className="vg-status">
            {t("pair.alreadyConnected")}{" "}
            <a href={publicPath("/")} className="vg-text-button" style={{ display: "inline" }}>{t("pair.openApp")}</a>
          </p>
        ) : mode === "email" ? (
          <form className="vg-form" onSubmit={submitEmail}>
            <GlassField label={t("cloudBuy.signIn.email")} htmlFor="signin-email" icon="mail">
              <input
                id="signin-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setSent(false);
                  setOtp("");
                }}
                autoComplete="email"
                inputMode="email"
                spellCheck={false}
              />
            </GlassField>
            {sent ? (
              <>
                <GlassField label={t("pair.emailCode")} htmlFor="signin-code" icon="key">
                  <input
                    id="signin-code"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="12345678"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    spellCheck={false}
                    style={{ fontFamily: "ui-monospace, monospace", fontSize: 15, letterSpacing: "0.12em" }}
                  />
                </GlassField>
                <GlassField label={t("pair.deviceLabel")} htmlFor="signin-label" icon="person">
                  <input id="signin-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} />
                </GlassField>
              </>
            ) : null}
            {reasonWorthShowing(reason) && !connected ? <GlassStatus>{reasonWorthShowing(reason)}</GlassStatus> : null}
            {error ? <GlassStatus error>{error}</GlassStatus> : null}
            <GlassSubmit disabled={busy || !email.includes("@") || (sent && otp.replace(/\D/g, "").length < 8)} busy={busy}>
              {t(busy ? (sent ? "pair.signingIn" : "pair.sending") : sent ? "pair.signIn" : "cloudBuy.signIn.send")}
            </GlassSubmit>
            {sent ? (
              <p className="vg-switch"><GlassTextButton onClick={() => setSent(false)}>{t("pair.resend")}</GlassTextButton></p>
            ) : null}
            <p className="vg-switch"><GlassTextButton onClick={() => switchMode("code")}>{t("pair.useCode")}</GlassTextButton></p>
          </form>
        ) : (
          <form className="vg-form" onSubmit={submitCode}>
            <GlassField label={t("pair.code")} htmlFor="pair-code" icon="key">
              <input
                id="pair-code"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  setAttemptId(newAttemptId());
                }}
                placeholder="XXXX-XXXX-XXXX"
                autoComplete="one-time-code"
                autoCapitalize="characters"
                spellCheck={false}
                style={{ fontFamily: "ui-monospace, monospace", fontSize: 15, letterSpacing: "0.12em" }}
              />
            </GlassField>
            <GlassField label={t("pair.deviceLabel")} htmlFor="pair-label" icon="person">
              <input id="pair-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} />
            </GlassField>
            {error ? <GlassStatus error>{error}</GlassStatus> : null}
            <GlassSubmit disabled={busy || code.replace(/[^a-z0-9]/gi, "").length < 12} busy={busy}>
              {t(busy ? "pair.connecting" : "pair.connect")}
            </GlassSubmit>
            {emailOffered ? (
              <p className="vg-switch"><GlassTextButton onClick={() => switchMode("email")}>{t("pair.useEmail")}</GlassTextButton></p>
            ) : null}
          </form>
        )}
      </GlassAuthCard>
    </main>
  );
}
