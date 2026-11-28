# Code Graph Review

_Generated 2026-11-28T17:17:31.007634+00:00 by `scripts/build-memory.py`._

## 1. Architecture and components

The source tree holds **2455 modules** connected by **5267 imports**.

```mermaid
graph TD
  App["App"] --> Shell["Shell / surfaces"]
  Component["component (655)"]
  App --> components_AboutDialog_tsx["components/AboutDialog.tsx"]
  App --> components_AboutMeSettings_tsx["components/AboutMeSettings.tsx"]
  App --> components_AccountMenu_tsx["components/AccountMenu.tsx"]
  App --> components_AccountMove_tsx["components/AccountMove.tsx"]
  App --> components_ActivityPanel_tsx["components/ActivityPanel.tsx"]
  App --> components_ActivityRun_tsx["components/ActivityRun.tsx"]
  App --> components_ActivitySection_tsx["components/ActivitySection.tsx"]
  App --> components_AdminOnly_tsx["components/AdminOnly.tsx"]
  Library["library (348)"]
  App --> lib_activity_focus_ts["lib/activity-focus.ts"]
  App --> lib_activity_runs_ts["lib/activity-runs.ts"]
  App --> lib_activity_text_ts["lib/activity-text.ts"]
  App --> lib_activity_ts["lib/activity.ts"]
  App --> lib_admin_scope_ts["lib/admin-scope.ts"]
  App --> lib_ai_switch_ts["lib/ai-switch.ts"]
  App --> lib_analytics_allowlist_ts["lib/analytics-allowlist.ts"]
  App --> lib_analytics_ts["lib/analytics.ts"]
  State["state (26)"]
  App --> state_api_ts["state/api.ts"]
  App --> state_bot_patch_queue_ts["state/bot-patch-queue.ts"]
  App --> state_chat_error_ts["state/chat-error.ts"]
  App --> state_config_status_ts["state/config-status.ts"]
  App --> state_engine_install_ts["state/engine-install.ts"]
  App --> state_inbox_ts["state/inbox.ts"]
  App --> state_live_call_ts["state/live-call.ts"]
  App --> state_new_task_once_ts["state/new-task-once.ts"]
  Module["module (534)"]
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
| `lib/thread-list.ts` — every channel's tasks, flattened | ported from `packages/client/src/lib/threads.ts` | 21 |
| `lib/message-permalink.ts` — deep links to a message | ported from `packages/client/src/lib/permalink.ts` | 14 |
| `lib/channel-lifecycle.ts` — leave/delete/archive + undo | ported from `components/ChannelMenu.tsx` | 24 |
| `components/ThreadsPage.tsx` — the global Threads surface | written here, on the three libs above | 5 DOM |
| `lib/usage-meter.ts` — next plan from the server | **Whilo's own**, not ported | pre-existing |

Reached from a rendered surface: the role math and per-channel permissions from `RolesPanel` and
`room-panel/MembersColumn`; `thread-list` and `message-permalink` from `ThreadsPage`; `channel-pins`
and `channel-refs` from the message list; `thread-range` from `task-from-message`.
Still orphaned (lib + tests only, next cycle wires them): `channel-lifecycle`.

## 3b. Tier S+ feature matrix

| Surface | What it does | Stability |
| --- | --- | --- |
| Cargos (`RolesPanel`) | create/rename/reorder roles, per-area grants, computer level | covered by `lib/roles` + server tests |
| Members column | people + agents grouped by owner/hoisted role/status | covered by `lib/member-groups` |
| Channel access | `open` / `roles` / `private`, with role picker | covered by `lib/channel-access` |
| Channel permissions | allow/deny/inherit per role, person overrides | covered by `lib/channel-permissions` |
| Threads | cross-channel task list, filter, group, deep link | covered by 64 tests |
| Task from message | turns a picked message into a seeded task | covered by `lib/task-from-message` |
| Upgrade funnel | preview → confirm → settled, with events | `lib/funnel-events`, wired in `CloudUsageMeter` |

## 4. Non-test modules with no inbound import (first 25 of 1580)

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
