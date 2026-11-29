// Messages: the phone-first quick composer. Unlike a chat, it only opens once a phone is paired — the phone is where
// the message is written and read, so the surface leads with connecting one and only then shows the composer. It rides
// the send path the chat already uses (`send` / `sendGroup`), so it is the same session, server and idempotent sendId.
import { useMemo, useRef, useState } from "react";
import { Bot as BotIcon, Check, Loader2, MessagesSquare, Send, Smartphone, TriangleAlert, Users } from "lucide-react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { useStore, type Bot, type Group } from "@/state/store";
import { BotAvatar } from "./Avatar";
import { MessageChannels } from "./MessageChannels";
import { EmptyState } from "./empty-state/EmptyState";
import { PhoneSetupFlowView, usePhoneSetupController } from "./PhoneSetupFlow";

type Recipient =
  | { kind: "bot"; id: string; name: string; bot: Bot }
  | { kind: "group"; id: string; name: string; group: Group };

type SendState =
  | { phase: "idle" }
  | { phase: "sending" }
  | { phase: "sent"; who: string }
  | { phase: "failed" };

/** Every pet and channel this person can write to, pets first and each list in the person's own order. DMs (a group
 * with `dm`) are left out: they open from the pet they belong to, and listing them here would double the same door. */
export function messageRecipients(bots: readonly Bot[], groups: readonly Group[]): Recipient[] {
  const pets: Recipient[] = bots
    .filter((bot) => !(bot as { hidden?: boolean }).hidden)
    .map((bot) => ({ kind: "bot", id: bot.id, name: bot.name, bot }));
  const channels: Recipient[] = groups
    .filter((group) => !group.dm)
    .map((group) => ({ kind: "group", id: group.id, name: group.name, group }));
  return [...pets, ...channels];
}

/** Whether a phone is paired and can carry messages: one paired device is enough for Messages to be useful. */
export function hasPairedPhone(paired: number): boolean {
  return paired > 0;
}

export function MessagesPage() {
  const c = usePhoneSetupController();
  const paired = c.state?.devices.length ?? 0;

  // No phone yet: the surface is the pairing flow, because Messages is written and read on the phone. Once one is
  // paired, the composer. The controller is the same one Settings uses, so pairing here is not a second way in.
  if (!hasPairedPhone(paired)) {
    return (
      <div className="h-full overflow-y-auto bg-app text-ink">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-6 py-8">
          <header className="flex flex-col items-center gap-2 text-center">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-accent/12 text-accent">
              <Smartphone size={22} aria-hidden="true" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight">{t("messages.phone.title")}</h1>
            <p className="max-w-md text-[13px] leading-6 text-ink-secondary">{t("messages.phone.detail")}</p>
          </header>
          <div className="rounded-2xl border border-hairline/40 bg-card px-5 py-7">
            <PhoneSetupFlowView controller={c} />
          </div>
          <MessageChannels onPairPhone={c.start} />
        </div>
      </div>
    );
  }

  return <MessagesComposer paired={paired} connectMore={c.start} />;
}

function MessagesComposer({ paired, connectMore }: { paired: number; connectMore: () => void }) {
  const { state, dispatch } = useStore();
  const recipients = useMemo(() => messageRecipients(state.bots, state.groups), [state.bots, state.groups]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [send, setSend] = useState<SendState>({ phase: "idle" });
  const field = useRef<HTMLTextAreaElement>(null);

  const recipient = recipients.find((one) => one.id === chosen) ?? null;
  const pets = recipients.filter((one) => one.kind === "bot");
  const channels = recipients.filter((one) => one.kind === "group");
  const canSend = Boolean(recipient) && text.trim().length > 0 && send.phase !== "sending";

  const pick = (one: Recipient) => {
    setChosen(one.id);
    setSend({ phase: "idle" });
    field.current?.focus();
  };

  const submit = () => {
    if (!recipient || text.trim().length === 0 || send.phase === "sending") return;
    const body = text;
    const who = recipient.name;
    setSend({ phase: "sending" });
    const onError = () => setSend({ phase: "failed" });
    if (recipient.kind === "bot") dispatch({ type: "send", botId: recipient.bot.id, text: body, onError });
    else dispatch({ type: "sendGroup", groupId: recipient.group.id, text: body, onError });
    // The store answers in the background; the surface shows it went and clears the composer, ready for the next one.
    setText("");
    setSend({ phase: "sent", who });
    field.current?.focus();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-app text-ink">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-6 py-6">
        <header className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h1 className="text-xl font-semibold tracking-tight">{t("messages.title")}</h1>
            <p className="text-[13px] leading-5 text-ink-secondary">{t("messages.subtitle")}</p>
          </div>
          <button
            type="button"
            onClick={connectMore}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-hairline/50 px-3 py-1.5 text-[12px] text-ink-secondary transition-colors hover:bg-raised hover:text-ink"
          >
            <Smartphone size={13} aria-hidden="true" />
            {paired > 1 ? t("messages.phone.manage") : t("messages.phone.connect")}
          </button>
        </header>

        <MessageChannels onPairPhone={connectMore} />

        {recipients.length === 0 ? (
          <EmptyState
            className="rounded-2xl border border-hairline/40 bg-card"
            icon={MessagesSquare}
            title={t("messages.empty.title")}
            body={t("messages.empty.body")}
            example={{ title: t("es.messages.exampleTitle"), detail: t("es.messages.exampleDetail") }}
            primaryAction={{ label: t("es.messages.createPet"), onClick: () => dispatch({ type: "newBot" }), icon: BotIcon }}
          />
        ) : (
          <>
            <div className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium uppercase tracking-[0.06em] text-ink-secondary">{t("messages.to")}</span>
              <div role="radiogroup" aria-label={t("messages.to")} className="flex flex-wrap gap-1.5">
                {pets.length > 0 && (
                  <span className="w-full pb-0.5 text-[11px] font-medium uppercase tracking-[0.08em] text-ink-tertiary">{t("messages.pets")}</span>
                )}
                {pets.map((one) => (
                  <RecipientChip key={one.id} one={one} selected={chosen === one.id} onPick={() => pick(one)} />
                ))}
                {channels.length > 0 && (
                  <span className="w-full pb-0.5 pt-2 text-[11px] font-medium uppercase tracking-[0.08em] text-ink-tertiary">{t("messages.channels")}</span>
                )}
                {channels.map((one) => (
                  <RecipientChip key={one.id} one={one} selected={chosen === one.id} onPick={() => pick(one)} />
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label className="sr-only" htmlFor="quick-message-field">{t("messages.placeholder")}</label>
              <textarea
                id="quick-message-field"
                ref={field}
                value={text}
                onChange={(event) => { setText(event.target.value); if (send.phase !== "sending") setSend({ phase: "idle" }); }}
                onKeyDown={onKeyDown}
                rows={4}
                placeholder={t("messages.placeholder")}
                className="w-full resize-none rounded-xl border border-hairline/60 bg-card px-3.5 py-3 text-[14px] leading-6 text-ink placeholder:text-ink-tertiary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
              <div className="flex items-center justify-between gap-3">
                <p role="status" aria-live="polite" className="min-w-0 text-[12px] leading-4">
                  <SendNote send={send} hasRecipient={Boolean(recipient)} hasText={text.trim().length > 0} />
                </p>
                <button
                  type="button"
                  onClick={submit}
                  disabled={!canSend}
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium transition-colors",
                    canSend ? "bg-accent text-white hover:brightness-110" : "cursor-not-allowed bg-raised text-ink-tertiary",
                  )}
                >
                  {send.phase === "sending" ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Send size={14} aria-hidden="true" />}
                  {send.phase === "sending" ? t("messages.sending") : t("messages.send")}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function SendNote({ send, hasRecipient, hasText }: { send: SendState; hasRecipient: boolean; hasText: boolean }) {
  if (send.phase === "failed") {
    return (
      <span className="inline-flex items-center gap-1.5 text-danger">
        <TriangleAlert size={13} aria-hidden="true" />
        {t("messages.failed")}
      </span>
    );
  }
  if (send.phase === "sent") {
    return (
      <span className="inline-flex items-center gap-1.5 text-success">
        <Check size={13} aria-hidden="true" />
        {t("messages.sent", { who: send.who })}
      </span>
    );
  }
  if (!hasRecipient) return <span className="text-ink-secondary">{t("messages.needRecipient")}</span>;
  if (!hasText) return <span className="text-ink-secondary">{t("messages.needText")}</span>;
  return null;
}

function RecipientChip({ one, selected, onPick }: { one: Recipient; selected: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onPick}
      className={cn(
        "inline-flex h-8 max-w-[220px] items-center gap-1.5 rounded-full border px-2.5 text-[13px] transition-colors",
        selected ? "border-accent bg-accent/10 text-ink" : "border-hairline/60 text-ink-secondary hover:bg-raised hover:text-ink",
      )}
    >
      {one.kind === "bot"
        ? <BotAvatar bot={one.bot} size={18} />
        : <span className="grid size-[18px] shrink-0 place-items-center rounded-full bg-raised"><Users size={11} aria-hidden="true" /></span>}
      <span className="min-w-0 truncate">{one.name}</span>
    </button>
  );
}