// The messaging channels Messages can reach: apps joined through a connected-apps connector
// (Telegram, Discord, Slack — the same authorize flow the Apps panel uses) and apps carried by a
// paired phone (iMessage and WhatsApp ride the phone's own share sheet through PHONE_* jobs; there
// is no desktop transport for them — the companion sidecar and the Electron shell expose none).
import type { LocaleKey } from "@/locales";
import { api } from "@/state/store";
import type { PhoneCapability, PhonePlatform } from "../../shared/phone-apps";
import { hasActiveConnection, type ConnectorStatus } from "./connector-status";
import type { PublicPhone } from "./phones";

export type ChannelTransport = "connector" | "phone";

export interface MessageChannel {
  id: string;
  /** Brand name; proper nouns are not localized. */
  name: string;
  detailKey: LocaleKey;
  transport: ChannelTransport;
  /** Connector channels: the connected-apps toolkit slug. */
  connectorSlug?: string;
  /** Phone channels: the capability the paired phone must allow, and the job it runs. */
  phoneCapability?: PhoneCapability;
  phoneTool?: "PHONE_SEND_MESSAGE" | "PHONE_SEND_WHATSAPP";
  /** When set, only phones on this platform carry the channel (iMessage is iOS-only). */
  phonePlatform?: PhonePlatform;
}

export const MESSAGE_CHANNELS: readonly MessageChannel[] = [
  { id: "imessage", name: "iMessage", transport: "phone", phoneCapability: "messages", phoneTool: "PHONE_SEND_MESSAGE", phonePlatform: "ios", detailKey: "messages.connections.imessage" },
  { id: "telegram", name: "Telegram", transport: "connector", connectorSlug: "telegram", detailKey: "messages.connections.telegram" },
  { id: "whatsapp", name: "WhatsApp", transport: "phone", phoneCapability: "messages", phoneTool: "PHONE_SEND_WHATSAPP", detailKey: "messages.connections.whatsapp" },
  { id: "discord", name: "Discord", transport: "connector", connectorSlug: "discord", detailKey: "messages.connections.discord" },
  { id: "slack", name: "Slack", transport: "connector", connectorSlug: "slack", detailKey: "messages.connections.slack" },
];

export type ChannelState = "connected" | "pending" | "connect" | "needs-phone" | "unavailable";

export interface ChannelView {
  channel: MessageChannel;
  state: ChannelState;
  /** For phone channels: the paired phone that carries it, when one does. */
  phone?: PublicPhone;
}

/** The paired phones that could carry this channel: the OS grant is present and the platform fits. */
export function phonesForChannel(channel: MessageChannel, phones: readonly PublicPhone[]): PublicPhone[] {
  if (channel.transport !== "phone" || !channel.phoneCapability) return [];
  const capability = channel.phoneCapability;
  return phones.filter((phone) =>
    Boolean(phone.registration.capabilities[capability]) &&
    (!channel.phonePlatform || phone.registration.platform === channel.phonePlatform));
}

export function channelView(
  channel: MessageChannel,
  services: Record<string, ConnectorStatus>,
  phones: readonly PublicPhone[],
  connectorsConfigured = true,
): ChannelView {
  if (channel.transport === "connector") {
    const slug = channel.connectorSlug ?? channel.id;
    if (!connectorsConfigured) return { channel, state: "unavailable" };
    const status = services[slug];
    if (hasActiveConnection(status)) return { channel, state: "connected" };
    if (status?.pending === true) return { channel, state: "pending" };
    return { channel, state: "connect" };
  }
  const candidates = phonesForChannel(channel, phones);
  if (!candidates.length) return { channel, state: "needs-phone" };
  return { channel, state: "connected", phone: candidates.find((phone) => phone.online) ?? candidates[0] };
}

export function messageChannelViews(
  services: Record<string, ConnectorStatus>,
  phones: readonly PublicPhone[],
  connectorsConfigured = true,
): ChannelView[] {
  return MESSAGE_CHANNELS.map((channel) => channelView(channel, services, phones, connectorsConfigured));
}

/** The route a person-initiated send takes: the phone's own job queue, keyed by the phone's registry key. */
export function phoneJobsPath(key: string): string {
  return `/api/phones/${encodeURIComponent(key)}/jobs`;
}

export interface PhoneJobAnswer {
  ok: boolean;
  result?: unknown;
  error?: string;
  code?: string;
}

/** Queue the channel's send tool on this phone. The answer resolves when the phone reports back — the person still
 * taps Send on the phone itself — so callers wait (the route holds the request for the job's outcome). */
export function sendPhoneChannelMessage(
  phone: PublicPhone,
  channel: MessageChannel,
  to: string,
  text: string,
): Promise<PhoneJobAnswer> {
  if (!channel.phoneTool) return Promise.reject(new Error(`Channel ${channel.id} has no phone tool.`));
  return api<PhoneJobAnswer>(phoneJobsPath(phone.key), {
    method: "POST",
    body: JSON.stringify({ tool: channel.phoneTool, arguments: { to, text } }),
    // PHONE_SEND_TIMEOUT_MS server-side is 120s; leave headroom for the round trip.
    timeoutMs: 130_000,
  });
}
