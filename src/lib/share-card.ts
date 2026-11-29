// A 1200x630 PNG share card for a bot template: avatar, name and tagline on a dark brand card.
// Hand-rolled canvas — no dependencies.
import { productName } from "./brand";
import { t } from "./i18n";

export const SHARE_CARD_WIDTH = 1200;
export const SHARE_CARD_HEIGHT = 630;

export interface ShareCardSpec {
  name: string;
  tagline?: string;
  avatarUrl?: string | null;
}

export interface ReferralCardSpec {
  name: string;
  tagline?: string;
  avatarUrl?: string | null;
  /** The referral link drawn on the card; pass referralLink(). */
  link: string;
}

const CARD_BG = "#0b0b10";
const CARD_INK = "#f4f4f5";
const CARD_MUTED = "#a1a1aa";
const FALLBACK_ACCENT = "#1084fe";

function accentColor(): string {
  try {
    const value = getComputedStyle(document.documentElement).getPropertyValue("--color-accent").trim();
    return /^#[0-9a-f]{6}$/i.test(value) ? value : FALLBACK_ACCENT;
  } catch {
    return FALLBACK_ACCENT;
  }
}

async function loadAvatar(url: string): Promise<HTMLImageElement | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const bitmap = await createImageBitmap(await response.blob());
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
    bitmap.close();
    const image = new Image();
    image.src = canvas.toDataURL();
    await image.decode();
    return image;
  } catch {
    return null;
  }
}

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]?.toUpperCase() ?? "").join("") || "?";
}

export async function renderShareCard(spec: ShareCardSpec): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = SHARE_CARD_WIDTH;
  canvas.height = SHARE_CARD_HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas unavailable");
  const accent = accentColor();

  context.fillStyle = CARD_BG;
  context.fillRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);

  // Accent glow behind the avatar.
  const glow = context.createRadialGradient(300, 300, 40, 300, 315, 320);
  glow.addColorStop(0, `${accent}55`);
  glow.addColorStop(1, "transparent");
  context.fillStyle = glow;
  context.fillRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);

  const avatarSize = 220;
  const avatarX = 84;
  const avatarY = (SHARE_CARD_HEIGHT - avatarSize) / 2;
  context.save();
  context.beginPath();
  context.arc(avatarX + avatarSize / 2, avatarY + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
  context.clip();
  context.fillStyle = accent;
  context.fillRect(avatarX, avatarY, avatarSize, avatarSize);
  const avatar = spec.avatarUrl ? await loadAvatar(spec.avatarUrl) : null;
  if (avatar) {
    const scale = Math.max(avatarSize / avatar.width, avatarSize / avatar.height);
    const width = avatar.width * scale;
    const height = avatar.height * scale;
    context.drawImage(avatar, avatarX + (avatarSize - width) / 2, avatarY + (avatarSize - height) / 2, width, height);
  } else {
    context.fillStyle = "rgba(255,255,255,0.92)";
    context.font = "700 96px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(initials(spec.name), avatarX + avatarSize / 2, avatarY + avatarSize / 2 + 6);
  }
  context.restore();
  context.beginPath();
  context.arc(avatarX + avatarSize / 2, avatarY + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
  context.strokeStyle = "rgba(255,255,255,0.14)";
  context.lineWidth = 3;
  context.stroke();

  const textX = avatarX + avatarSize + 56;
  context.textAlign = "left";
  context.textBaseline = "alphabetic";
  context.fillStyle = CARD_MUTED;
  context.font = "600 30px system-ui, sans-serif";
  context.fillText(t("templateShare.cardKicker"), textX, 300);

  context.fillStyle = CARD_INK;
  context.font = "700 72px system-ui, sans-serif";
  const name = spec.name.length > 22 ? `${spec.name.slice(0, 21).trimEnd()}…` : spec.name;
  context.fillText(name, textX, 385);

  if (spec.tagline?.trim()) {
    context.fillStyle = CARD_MUTED;
    context.font = "400 32px system-ui, sans-serif";
    const tagline = spec.tagline.length > 44 ? `${spec.tagline.slice(0, 43).trimEnd()}…` : spec.tagline;
    context.fillText(tagline, textX, 445);
  }

  context.fillStyle = CARD_MUTED;
  context.font = "600 28px system-ui, sans-serif";
  context.fillText(productName(), SHARE_CARD_WIDTH - 84 - context.measureText(productName()).width, SHARE_CARD_HEIGHT - 72);

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("share card failed"))), "image/png");
  });
}

function truncateToWidth(context: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (context.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && context.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

/** The "Made with Whilo" card: pet avatar, name, tagline and the referral link in a pill. */
export async function renderReferralCard(spec: ReferralCardSpec): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = SHARE_CARD_WIDTH;
  canvas.height = SHARE_CARD_HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas unavailable");
  const accent = accentColor();

  context.fillStyle = CARD_BG;
  context.fillRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);

  const glow = context.createRadialGradient(300, 300, 40, 300, 315, 320);
  glow.addColorStop(0, `${accent}55`);
  glow.addColorStop(1, "transparent");
  context.fillStyle = glow;
  context.fillRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);

  const avatarSize = 220;
  const avatarX = 84;
  const avatarY = (SHARE_CARD_HEIGHT - avatarSize) / 2;
  context.save();
  context.beginPath();
  context.arc(avatarX + avatarSize / 2, avatarY + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
  context.clip();
  context.fillStyle = accent;
  context.fillRect(avatarX, avatarY, avatarSize, avatarSize);
  const avatar = spec.avatarUrl ? await loadAvatar(spec.avatarUrl) : null;
  if (avatar) {
    const scale = Math.max(avatarSize / avatar.width, avatarSize / avatar.height);
    const width = avatar.width * scale;
    const height = avatar.height * scale;
    context.drawImage(avatar, avatarX + (avatarSize - width) / 2, avatarY + (avatarSize - height) / 2, width, height);
  } else {
    context.fillStyle = "rgba(255,255,255,0.92)";
    context.font = "700 96px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(initials(spec.name), avatarX + avatarSize / 2, avatarY + avatarSize / 2 + 6);
  }
  context.restore();
  context.beginPath();
  context.arc(avatarX + avatarSize / 2, avatarY + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
  context.strokeStyle = "rgba(255,255,255,0.14)";
  context.lineWidth = 3;
  context.stroke();

  const textX = avatarX + avatarSize + 56;
  context.textAlign = "left";
  context.textBaseline = "alphabetic";
  context.fillStyle = CARD_MUTED;
  context.font = "600 30px system-ui, sans-serif";
  context.fillText(t("rf.cardKicker"), textX, 290);

  context.fillStyle = CARD_INK;
  context.font = "700 72px system-ui, sans-serif";
  const name = spec.name.length > 22 ? `${spec.name.slice(0, 21).trimEnd()}…` : spec.name;
  context.fillText(name, textX, 375);

  if (spec.tagline?.trim()) {
    context.fillStyle = CARD_MUTED;
    context.font = "400 32px system-ui, sans-serif";
    const tagline = spec.tagline.length > 44 ? `${spec.tagline.slice(0, 43).trimEnd()}…` : spec.tagline;
    context.fillText(tagline, textX, 435);
  }

  // Referral link slot: a pill under the text block, truncated to the card.
  const pillX = textX;
  const pillY = SHARE_CARD_HEIGHT - 168;
  const pillW = SHARE_CARD_WIDTH - 84 - pillX;
  const pillH = 72;
  context.beginPath();
  context.roundRect(pillX, pillY, pillW, pillH, pillH / 2);
  context.fillStyle = "rgba(255,255,255,0.06)";
  context.fill();
  context.strokeStyle = `${accent}66`;
  context.lineWidth = 2;
  context.stroke();

  context.fillStyle = CARD_INK;
  context.font = "500 30px system-ui, sans-serif";
  const shown = truncateToWidth(context, spec.link, pillW - 72);
  context.fillText(shown, pillX + 36, pillY + pillH / 2 + 11);

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("share card failed"))), "image/png");
  });
}
