# OpenBot (openbot.run) — bot/avatar icon inventory

Captured 2026-11-28 from `https://openbot.run/app-preview` (the interactive app
preview embedded in the landing page) via headless Chrome DOM dump. Files are
for review only — not wired into the app.

## Bot avatars ("bloub" generated avatars)

OpenBot renders each agent's avatar as an inline `<svg class="bloub-avatar-svg">`
(`viewBox="-158 -158 316 316"`, `transform: scale(1.15)`) wrapping a single
`<image>` whose `href` is a **WebP data URI** — i.e. the avatar is a raster
blob character, not an SVG path. The SVG wrapper only adds squircle clipping
and a subtle rim (`<g fill="none" stroke-linecap="round">` + gradient rim
shapes with `mix-blend-mode: plus-lighter`). Files below are the raw WebP
payloads (768×768 RGBA) exactly as served.

| File | Agent (preview demo data) | Role | Notes |
|------|---------------------------|------|-------|
| `bloub-atlas-team-lead.webp` | Atlas | Team lead | Warm orange/amber blob with dot eyes; also reused as the `#launch` channel cluster avatar |
| `bloub-forge-builder.webp` | Forge | Builder | Green blob character |
| `bloub-pulse-signals.webp` | Pulse | Signals | Blue blob character |
| `bloub-scout-research.webp` | Scout | Research | Purple/violet blob character |

Style notes: soft 3D "blob" mascots (think Slack's blob / Discord-style
avatars), glossy shading, thick rounded silhouette, two dot eyes. One avatar
per agent, color-coded by role. Avatars animate (`agent-avatar-motion-hover` /
`agent-avatar-motion-idle` classes) — the stills here are the idle frames.

## Agent portraits ("fred" / plush avatars)

Larger per-agent portrait images used in agent detail/rail contexts
(`sidebar-plush-ring-defs` suggests a decorative ring is overlaid in CSS).

| File | Size | Notes |
|------|------|-------|
| `fred-oeil0-x-B5AE1Y1c.webp` | 1331×976 RGBA | Agent portrait, appears next to Forge/Atlas rows |
| `fred-oeil0-y-Z71sxgXm.webp` | 1055×1252 RGBA | Agent portrait, appears next to launch-channel rows |

## Provider marks (rail "Uso"/usage logos + model picker)

Inline SVGs with `data-provider` attributes, drawn on the provider's native
viewBox. Notably, OpenBot's `codex` and `grok` path data is **identical** to
the paths already in `src/components/ProviderIcons.tsx` (`CodexMark`,
`GrokMark`) — Whilo and OpenBot share the same upstream source (Simple Icons /
official marks).

| File | viewBox | Provider | Notes |
|------|---------|----------|-------|
| `provider-claude.svg` | 0 0 248 248 | Anthropic Claude | Official starburst mark, single path |
| `provider-codex.svg` | 0 0 256 260 | OpenAI Codex | Hexagonal knot mark — same path as whilo `CodexMark` |
| `provider-grok.svg` | 0 0 24 24 | xAI Grok | Same path as whilo `GrokMark` |

## Misc custom icon

| File | viewBox | Notes |
|------|---------|-------|
| `credit-star.svg` | 0 0 24 24 | Filled 4-point "credit" star shown next to the credits indicator in the rail; custom-drawn (not lucide), single path |

## What OpenBot does NOT do

- Rail/navigation icons are stock **lucide** (`lucide-bot`, `lucide-waypoints`,
  `lucide-list-checks`, `lucide-chart-*`, `lucide-gallery-*`, `lucide-briefcase`,
  `lucide-store`, `lucide-settings`, `lucide-pin`, etc.) at `stroke-width=2`,
  `stroke=currentColor`, rendered at ~14–18px (`size-[14px]`, `ui-icon-button`).
- Only the avatars, provider marks and the credit star are custom artwork.
