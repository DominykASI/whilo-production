// The connections strip on Messages: one row per messaging channel, each either joined through the
// connected-apps service (Telegram, Discord, Slack — the same authorize flow the Apps panel runs) or
// carried by a paired phone (iMessage and WhatsApp open a send sheet on the phone itself). Phone
// channels have no desktop transport: pairing is the connect action, and the phone still asks its
// owner to tap Send before anything leaves it.
import { useEffect, useRef, useState } from "react";
import { Apple, Hash, Loader2, MessageCircle, MessagesSquare, Send, Smartphone, type LucideIcon } from "lucide-react";

import { api } from "@/state/store";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { connectorStatusMemory, preloadConnectedApps } from "@/lib/connected-apps";
import { pollConnector } from "@/lib/connector-poll";
import { reserveConnectionPage } from "@/lib/connector-oauth";
import { usePhones } from "@/lib/phones";
import { messageChannelViews, sendPhoneChannelMessage, type ChannelView, type MessageChannel } from "@/lib/message-channels";
import type { ConnectorStatus } from "@/lib/connector-status";

const ICONS: Record<string, LucideIcon> = {
  imessage: Apple,
  telegram: Send,
  whatsapp: MessageCircle,
  discord: MessagesSquare,
  slack: Hash,
};

export function MessageChannels({ onPairPhone }: { onPairPhone: () => void }) {
  const { phones } = usePhones();
  const [services, setServices] = useState<Record<string, ConnectorStatus>>(() => connectorStatusMemory()?.services ?? {});
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [localPending, setLocalPending] = useState<ReadonlySet<string>>(new Set());
  const polls = useRef(new Map<string, () => void>());

  const refreshServices = () =>
    preloadConnectedApps(true)
      .then((inventory) => setServices(inventory.services))
      .catch(() => {});

  useEffect(() => {
    let live = true;
    void preloadConnectedApps().then((inventory) => {
      if (live) setServices(inventory.services);
    });
    void api<{ configured?: boolean }>("/api/connectors/catalog", { background: true })
      .then((catalog) => {
        if (live) setConfigured(catalog.configured !== false);
      })
      .catch(() => {});
    return () => {
      live = false;
      for (const stop of polls.current.values()) stop();
      polls.current.clear();
    };
  }, []);

  const views = messageChannelViews(services, phones, configured !== false).map((view) => {
    const slug = view.channel.connectorSlug;
    return slug && localPending.has(slug) && view.state !== "connected" ? { ...view, state: "pending" as const } : view;
  });

  const connect = async (channel: MessageChannel) => {
    const slug = channel.connectorSlug;
    if (!slug || busy) return;
    setBusy(slug);
    setError(null);
    try {
      const result = await api<{ url?: unknown }>(`/api/connectors/${slug}/authorize`, { method: "POST" });
      const url = typeof result.url === "string" ? result.url : null;
      if (!url) throw new Error(t("messages.connections.failed"));
      const launch = reserveConnectionPage();
      const opened = await launch.open(url);
      launch.cancel();
      if (!opened) {
        setError(t("messages.connections.popupBlocked"));
        return;
      }
      setLocalPending((current) => new Set(current).add(slug));
      const before = connectorStatusMemory()?.services?.[slug] ?? services[slug];
      const stop = pollConnector(
        before,
        () => api<{ services?: Record<string, ConnectorStatus> }>(`/api/connectors?services=${slug}`, { background: true })
          .then((answer) => answer.services?.[slug]),
        () => {
          polls.current.delete(slug);
          setLocalPending((current) => {
            const next = new Set(current);
            next.delete(slug);
            return next;
          });
          void refreshServices();
        },
      );
      polls.current.set(slug, stop);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const disconnect = (channel: MessageChannel) => {
    const slug = channel.connectorSlug;
    if (!slug || busy) return;
    setBusy(slug);
    setError(null);
    void api(`/api/connectors/${slug}`, { method: "DELETE" })
      .then(() => refreshServices())
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(null));
  };

  return (
    <section className="flex flex-col gap-2" aria-labelledby="message-channels-title">
      <div className="flex flex-col gap-0.5">
        <h2 id="message-channels-title" className="text-[12px] font-medium uppercase tracking-[0.06em] text-ink-secondary">
          {t("messages.connections.title")}
        </h2>
        <p className="text-[12px] leading-5 text-ink-tertiary">{t("messages.connections.subtitle")}</p>
      </div>
      <ul className="flex flex-col divide-y divide-hairline/30 rounded-2xl border border-hairline/40 bg-card">
        {views.map((view) => (
          <ChannelRow
            key={view.channel.id}
            view={view}
            busy={busy !== null}
            thisBusy={busy === (view.channel.connectorSlug ?? view.channel.id)}
            onConnect={() => void connect(view.channel)}
            onDisconnect={() => disconnect(view.channel)}
            onPairPhone={onPairPhone}
          />
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-[12px] leading-5 text-danger">{error}</p>
      )}
    </section>
  );
}

function ChannelRow({ view, busy, thisBusy, onConnect, onDisconnect, onPairPhone }: {
  view: ChannelView;
  busy: boolean;
  thisBusy: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
  onPairPhone: () => void;
}) {
  const { channel, state, phone } = view;
  const Icon = ICONS[channel.id] ?? Smartphone;
  const canSend = state === "connected" && channel.transport === "phone" && phone !== undefined && channel.phoneTool !== undefined;
  const [composing, setComposing] = useState(false);
  const [to, setTo] = useState("");
  const [text, setText] = useState("");
  const [phase, setPhase] = useState<"idle" | "sending" | "done" | "failed">("idle");
  const [failure, setFailure] = useState<string | null>(null);

  const closeComposer = () => {
    setComposing(false);
    setPhase("idle");
    setFailure(null);
  };

  const send = async () => {
    if (!phone || !channel.phoneTool || phase === "sending") return;
    setPhase("sending");
    setFailure(null);
    try {
      const answer = await sendPhoneChannelMessage(phone, channel, to.trim(), text);
      if (answer.ok) setPhase("done");
      else {
        setPhase("failed");
        setFailure(answer.error ?? t("messages.connections.sendFailed"));
      }
    } catch (e) {
      setPhase("failed");
      setFailure(e instanceof Error ? e.message : String(e));
    }
  };

  const action = (() => {
    if (thisBusy) return <Loader2 size={13} className="animate-spin text-ink-tertiary" aria-hidden="true" />;
    if (state === "connected" && channel.transport === "connector") {
      return (
        <button
          type="button"
          onClick={onDisconnect}
          disabled={busy}
          className="text-[12px] text-ink-tertiary transition-colors hover:text-danger disabled:opacity-40"
        >
          {t("messages.connections.disconnect")}
        </button>
      );
    }
    if (state === "connected") {
      if (!canSend) return null;
      return (
        <button
          type="button"
          onClick={() => setComposing((open) => !open)}
          className="inline-flex h-8 items-center rounded-full border border-hairline/40 px-3 text-[12px] font-medium text-ink-secondary transition-colors hover:bg-raised"
        >
          {t("messages.connections.send")}
        </button>
      );
    }
    if (state === "pending") {
      return <span className="text-[12px] text-ink-tertiary">{t("messages.connections.pending")}</span>;
    }
    if (state === "unavailable") {
      return <span className="text-[12px] text-ink-tertiary">{t("messages.connections.unavailable")}</span>;
    }
    if (state === "needs-phone") {
      return (
        <button
          type="button"
          onClick={onPairPhone}
          className="inline-flex h-8 items-center rounded-full bg-accent px-3 text-[12px] font-medium text-white transition-colors hover:brightness-110"
        >
          {t("messages.connections.pairPhone")}
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={onConnect}
        disabled={busy}
        className={cn(
          "inline-flex h-8 items-center rounded-full px-3 text-[12px] font-medium transition-colors",
          busy ? "cursor-not-allowed bg-raised text-ink-tertiary" : "bg-accent text-white hover:brightness-110",
        )}
      >
        {t("messages.connections.connect")}
      </button>
    );
  })();

  const status = state === "connected" && channel.transport === "phone" && phone
    ? t("messages.connections.viaPhone", { phone: phone.registration.name })
    : state === "connected" && channel.transport === "connector"
      ? t("messages.connections.connected")
      : null;

  return (
    <li className="flex flex-col gap-2 px-3.5 py-3">
      <div className="flex items-center gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-raised text-ink-secondary">
          <Icon size={15} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="truncate text-[13px] font-medium text-ink">{channel.name}</span>
            {status && <span className="truncate text-[12px] text-success">{status}</span>}
          </div>
          <p className="truncate text-[12px] leading-5 text-ink-tertiary">{t(channel.detailKey)}</p>
        </div>
        <div className="flex shrink-0 items-center">{action}</div>
      </div>
      {composing && canSend && phone && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <input
            value={to}
            onChange={(event) => setTo(event.target.value)}
            placeholder={t("messages.connections.sendTo")}
            aria-label={t("messages.connections.sendTo")}
            className="h-8 w-full rounded-lg border border-hairline/40 bg-raised px-2.5 text-[12px] text-ink placeholder:text-ink-tertiary focus:outline-none"
          />
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={t("messages.connections.sendText")}
            aria-label={t("messages.connections.sendText")}
            rows={2}
            className="w-full resize-none rounded-lg border border-hairline/40 bg-raised px-2.5 py-1.5 text-[12px] leading-5 text-ink placeholder:text-ink-tertiary focus:outline-none"
          />
          {phase === "done" && (
            <p className="text-[12px] leading-5 text-success">{t("messages.connections.sendDone", { phone: phone.registration.name })}</p>
          )}
          {phase === "failed" && failure && (
            <p role="alert" className="text-[12px] leading-5 text-danger">{failure}</p>
          )}
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={phase === "sending" || !to.trim() || !text.trim()}
              className={cn(
                "inline-flex h-8 items-center rounded-full px-3 text-[12px] font-medium transition-colors",
                phase === "sending" || !to.trim() || !text.trim()
                  ? "cursor-not-allowed bg-raised text-ink-tertiary"
                  : "bg-accent text-white hover:brightness-110",
              )}
            >
              {phase === "sending" ? t("messages.connections.sending") : t("messages.connections.send")}
            </button>
            <button
              type="button"
              onClick={closeComposer}
              className="text-[12px] text-ink-tertiary transition-colors hover:text-ink"
            >
              {t("common.cancel")}
            </button>
          </div>
        </form>
      )}
    </li>
  );
}
