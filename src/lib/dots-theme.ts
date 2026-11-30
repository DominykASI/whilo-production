/**
 * Dots theme — the openbot.run visual language, applied when the Whilo
 * experience mode is "dots".
 *
 * Contract for consumers (anything under `src/components/dots/` or any surface
 * rendered while `whiloMode === "dots"`):
 *
 * - `applyDotsTheme(true)` sets `data-dots-theme` on `<html>`. The matching
 *   block in `src/styles.css` then re-declares the whole `--color-*` skin
 *   token set with the openbot palette, so existing whilo components pick up
 *   the look with no per-component work, and it defines the `--dots-*`
 *   namespace below for dots-specific values the skin tokens don't cover
 *   (raw openbot tokens: status colors, type scale, spacing, radii, motion).
 * - `data-dots-theme` wins over `data-skin` on the same element because the
 *   block sits after every `[data-skin]` block in styles.css. Elements that
 *   open their own `[data-skin]` context (the skin picker's live previews)
 *   still render their own skin — custom properties resolve on the element
 *   that declares them, so previews are unaffected.
 * - Dark only. openbot.run ships a light scheme too
 *   (`data-openbot-color-scheme=light`), but the Dots experience is dark-first;
 *   the light overrides are intentionally not ported.
 * - `DOTS_TOKENS` mirrors the `--dots-*` declarations for tests and for
 *   consumers that need a value in JS (canvas drawing, SVG attrs). Keep it in
 *   sync with the `[data-dots-theme]` block in styles.css.
 */
export const DOTS_THEME_ATTR = "data-dots-theme";

export const DOTS_TOKENS = {
  // Accent family — openbot --openbot-accent*
  accent: "#007cf7",
  accentHover: "#1f8fff",
  accentSoft: "#007cf729",
  accentStrong: "#007cf757",
  accentText: "#42a0ff",
  accentOn: "#ffffff",
  // Surfaces — openbot --openbot-bg-* / --openbot-bg-surface*
  bgCanvas: "#1a1a1a",
  bgFrame: "#0d0d0d",
  bgSidebar: "#1a1a1a",
  bgSheet: "#141414",
  bgSheetInset: "#101010",
  bgSurface: "#212121",
  bgSurfaceRaised: "#242424",
  bgControl: "#212121",
  bgControlHover: "#242424",
  bgControlActive: "#2a2a2a",
  bgGrouped: "#212121",
  bgOverlay: "#1a1a1aeb",
  bgGlass: "#212121c2",
  // Lines — openbot --openbot-border* / --openbot-hover
  border: "#ffffff09",
  borderStrong: "#ffffff0b",
  borderGrouped: "#333335",
  borderChromeGlass: "#ffffff14",
  hover: "#ffffff0f",
  // Ink — openbot --openbot-text-*
  textPrimary: "#ffffff",
  textSecondary: "#dcdcdc",
  textMuted: "#979797",
  textDim: "#6a6a6a",
  textPlaceholder: "#bfbfbf",
  textReadable: "#ffffff85",
  // Status — openbot --openbot-success / warning / danger / unread
  success: "#31cf76",
  successSoft: "#31cf761f",
  successWash: "#31cf760b",
  successText: "#31cf76",
  warning: "#ff9412",
  warningSoft: "#ff94121f",
  danger: "#fd2f3b",
  dangerHover: "#fd5d67",
  dangerSoft: "#fd2f3b29",
  dangerSoftHover: "#fd2f3b47",
  dangerText: "#ff6069",
  dangerBorder: "#fd2f3b80",
  // Presence dots — derived from the status family above
  presenceOnline: "#31cf76",
  presenceAway: "#ff9412",
  presenceBusy: "#fd2f3b",
  presenceUnreadSurface: "#74b9ff",
  presenceUnreadText: "#07131f",
  // Type — openbot --openbot-text-* / --openbot-leading-* / --openbot-weight-*
  fontSans: '-apple-system, BlinkMacSystemFont, "Inter Variable", "Segoe UI", "Noto Sans Arabic", sans-serif',
  fontMono: 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Monaco, Consolas, monospace',
  textSm: "13px",
  textMd: "14px",
  textLg: "15px",
  textXl: "16px",
  text2xl: "18px",
  text3xl: "24px",
  textDisplay: "32px",
  leadingMd: "20px",
  leadingLg: "22px",
  leadingXl: "22px",
  leading2xl: "24px",
  leading3xl: "30px",
  leadingDisplay: "38px",
  weightRegular: "400",
  weightMedium: "500",
  weightSemibold: "600",
  weightBold: "700",
  trackingTight: "-0.1px",
  trackingNormal: "0",
  trackingWide: "0.02em",
  // Radius — openbot --openbot-radius-* (px)
  radiusXs: "4px",
  radiusSm: "6px",
  radiusMd: "8px",
  radiusLg: "12px",
  radiusXl: "20px",
  radiusCard: "14px",
  radiusGrouped: "16px",
  radiusModal: "30px",
  radiusBubble: "22px",
  radiusPill: "999px",
  // Space — openbot --openbot-space-*
  space05: "2px",
  space1: "4px",
  space15: "6px",
  space2: "8px",
  space3: "12px",
  space4: "16px",
  space6: "24px",
  space8: "32px",
  // Controls — openbot --openbot-control-*
  controlXs: "24px",
  controlSm: "28px",
  controlMd: "32px",
  controlLg: "36px",
  controlXl: "40px",
  iconXs: "12px",
  iconSm: "14px",
  iconMd: "16px",
  iconLg: "20px",
  iconStroke: "2",
  iconStrokeLg: "1.5",
  // Motion — openbot --openbot-duration-* / --openbot-ease-*
  durationFast: "0.12s",
  durationNormal: "0.16s",
  durationSlow: "0.2s",
  durationOverlay: "0.24s",
  easeOut: "cubic-bezier(0.23, 1, 0.32, 1)",
  easeInOut: "cubic-bezier(0.77, 0, 0.175, 1)",
  // Elevation — openbot --openbot-shadow-*
  shadowOverlay: "0 12px 32px rgb(0 0 0 / 0.48)",
  shadowMenu: "rgb(0 0 0 / 0.45)",
  shadowRing: "rgb(0 0 0 / 0.04)",
  // Chrome
  scrollbarSize: "8px",
} as const;

export type DotsTokenName = keyof typeof DOTS_TOKENS;

export function applyDotsTheme(enabled: boolean): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (enabled) root.setAttribute(DOTS_THEME_ATTR, "");
  else root.removeAttribute(DOTS_THEME_ATTR);
}

export function removeDotsTheme(): void {
  applyDotsTheme(false);
}

export function isDotsThemeActive(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.hasAttribute(DOTS_THEME_ATTR);
}
