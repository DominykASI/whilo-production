# Code Graph Review

_Generated 2026-11-28T21:57:53.347013+00:00 by `scripts/build-memory.py`._

## 1. Architecture and components

The source tree holds **2476 modules** connected by **5293 imports**.

```mermaid
graph TD
  App["App"] --> Shell["Shell / surfaces"]
  Component["component (658)"]
  App --> components_AboutDialog_tsx["components/AboutDialog.tsx"]
  App --> components_AboutMeSettings_tsx["components/AboutMeSettings.tsx"]
  App --> components_AccountMenu_tsx["components/AccountMenu.tsx"]
  App --> components_AccountMove_tsx["components/AccountMove.tsx"]
  App --> components_ActivityPanel_tsx["components/ActivityPanel.tsx"]
  App --> components_ActivityRun_tsx["components/ActivityRun.tsx"]
  App --> components_ActivitySection_tsx["components/ActivitySection.tsx"]
  App --> components_AdminOnly_tsx["components/AdminOnly.tsx"]
  Library["library (354)"]
  App --> lib_activity_focus_ts["lib/activity-focus.ts"]
  App --> lib_activity_runs_ts["lib/activity-runs.ts"]
  App --> lib_activity_text_ts["lib/activity-text.ts"]
  App --> lib_activity_ts["lib/activity.ts"]
  App --> lib_admin_scope_ts["lib/admin-scope.ts"]
  App --> lib_ai_switch_ts["lib/ai-switch.ts"]
  App --> lib_analytics_allowlist_ts["lib/analytics-allowlist.ts"]
  App --> lib_analytics_ts["lib/analytics.ts"]
  State["state (27)"]
  App --> state_api_ts["state/api.ts"]
  App --> state_bot_patch_queue_ts["state/bot-patch-queue.ts"]
  App --> state_channel_presence_ts["state/channel-presence.ts"]
  App --> state_chat_error_ts["state/chat-error.ts"]
  App --> state_config_status_ts["state/config-status.ts"]
  App --> state_engine_install_ts["state/engine-install.ts"]
  App --> state_inbox_ts["state/inbox.ts"]
  App --> state_live_call_ts["state/live-call.ts"]
  Module["module (536)"]
  App --> ___companion_src_routes_ts["../companion/src/routes.ts"]
  App --> ___electron_chrome_rail_d_mts["../electron/chrome-rail.d.mts"]
  App --> ___electron_cloud_account_d_mts["../electron/cloud-account.d.mts"]
  App --> ___electron_cloud_buy_d_mts["../electron/cloud-buy.d.mts"]
  App --> ___electron_cloud_home_d_mts["../electron/cloud-home.d.mts"]
  App --> ___electron_cloud_list_d_mts["../electron/cloud-list.d.mts"]
  App --> ___electron_cloud_rail_d_mts["../electron/cloud-rail.d.mts"]
  App --> ___electron_cloud_send_parts_d_mts["../electron/cloud-send-parts.d.mts"]
```

Full machine-readable graph: `.agent-memory/knowledge-graph.json`, Mermaid source: `docs/codegraph.mmd`.

## 2. User journey and the sales funnel

```mermaid
flowchart LR
  Visit[Visit] --> Free[Free plan]
  Free -->|hits a limit| Offer[Upgrade prompt]
  Offer -->|accepts| Starter[Starter]
  Offer -->|declines| Free
  Starter --> Personal --> Pro --> Max
  Pro -->|adds teammates| Workspace[Shared workspace]
  Max -->|capacity| Ultra[High-volume runs]
```

## 3. What is ported from agentes-chat vs written here

| Module | Origin | Tests |
| --- | --- | --- |
| `lib/roles.ts` — role math (grants, rank, holders) | ported from `packages/client/src/lib/roles.ts` | 29 |
| `lib/channel-permissions.ts` — allow/deny/inherit | ported from `packages/engine/src/channel-permissions.ts` | 13 |
| `lib/channel-access.ts` — public/roles/private | ported from `packages/client/src/lib/channel-access.ts` | 13 |
| `lib/channel-refs.ts` — `#name` in a message | ported from `packages/client/src/lib/channel-refs.ts` | 13 |
| `lib/member-groups.ts` — members column grouping | ported from `components/members/MembersColumn.tsx` | 10 |
| `lib/thread-range.ts` — thread from a range | ported from `packages/client/src/lib/threads.ts` | 16 |
| `lib/channel-pins.ts` — multi-pin | ported from `components/ChannelPins.tsx` | 17 |
| `components/RolesPanel.tsx` — the Cargos surface | written here, on the ported role math | via `lib/roles` |
| `components/room-panel/MembersColumn.tsx` — merged into RoomPanel | written here, on ported grouping | via `lib/member-groups` |
| `lib/task-from-message.ts` — start a task from a message | written here (Whilo gap) | 17 |
| `server/routes/team-roles.ts` — persisted roles | written here, on `server/team-roles.ts` | 8 |
| `lib/usage-meter.ts` — next plan from the server | **Whilo's own**, not ported | pre-existing |
| `lib/upgrade-ladder.ts` — commercial ladder decisions (limit/locked/seat) | **Whilo's own**, wired to usage-meter/funnel | 8 |
| `components/UpgradeLadderNotice.tsx` — reusable upgrade-ladder surface | **Whilo's own** | 1 DOM |

## 4. 2026-11-29 verified cycles

### Cycle A — upgrade ladder / seat prompt
- Added `src/lib/upgrade-ladder.ts` as the commercial ladder decision layer over `usage-meter`/CloudUsage: `limitNoticeView`, `lockedFeatureView`, `seatPromptView`, `ladderNextStep`, headline/body helpers. Wired to existing funnel/usage-meter contracts (no hardcoded plan ladder; next step from server upgrades).
- Added `src/components/UpgradeLadderNotice.tsx` as a reusable ladder notice surface (gauge + CTA + usage/upgrade dialog path).
- Wired seat-pressure surface into `src/components/PeopleSection.tsx` via `useCloudUsage()` + `seatPromptView()`; shows upgrade prompt when seat meter is near/full.
- Locale keys `upgradeLadder.*` added across `src/locales/*.json` and `source-hashes.json`.
- Verification: `upgrade-ladder.test.ts` **8 passed**, `usage-meter.test.ts` **12 passed**, `funnel-events.test.ts` **15 passed**, `UpgradeLadderNotice.dom.test.tsx` **1 passed**. `oxlint` clean on touched files. `tsc -b` not completed in this large worktree (OOM/timeout).

### Cycle B — slowmode transcript indicator
- Added `src/components/ChannelSlowmodeIndicator.tsx` and rendered in `GroupView` transcript chrome for non-DM, non-setup channels with `slowmodeSeconds > 0`; `data-testid="channel-slowmode-indicator"` and `channelSlowmode.indicator` locale key.
- Verification: `ChannelSlowmodeIndicator.dom.test.tsx` **2 passed** (happy-dom); `shared/channel-slowmode.test.ts` **18 passed** (node config); `oxlint` on touched files **0 errors**. `tsc -b --pretty false` timed out at 150s with 4GB heap — not claimed green.
- No push, no deploy, no destructive data action.

## 5. Non-test modules with no inbound import (first 25 of 1592)

Candidates for wiring or deletion — each needs a human call before removal.

- `../companion/src/routes.ts`
- `../electron/chrome-rail.d.mts`
- `../electron/cloud-account.d.mts`
- `../electron/cloud-buy.d.mts`
- `../electron/cloud-home.d.mts`
- `../electron/cloud-list.d.mts`
- `../electron/cloud-rail.d.mts`
- `../electron/cloud-send-parts.d.mts`
- `../electron/cloud-send.d.mts`
- `../electron/cloud-sync.d.mts`
- `../electron/cloud-team-plan.d.mts`
- `../electron/company-backups.d.mts`
- `../electron/computer-sharing.d.mts`
- `../electron/desktop-notifications.d.mts`
- `../electron/desktop-prefs.d.mts`
- `../electron/device-link-protocol.d.mts`
- `../electron/egress-addresses.d.mts`
- `../electron/home-window.d.mts`
- `../electron/managed-desktop.d.mts`
- `../electron/onboarding-record.d.mts`
- `../electron/one-home.d.mts`
- `../electron/organization-branding.d.mts`
- `../electron/paced-typing.d.mts`
- `../electron/place-look.d.mts`
- `../electron/talk-shortcut.d.mts`
