# Code Graph Review

_Generated 2026-11-28T06:37:04.972882+00:00 by `scripts/build-memory.py`._

## 1. Architecture and components

The source tree holds **2423 modules** connected by **5241 imports**.

```mermaid
graph TD
  App["App"] --> Shell["Shell / surfaces"]
  Component["component (650)"]
  App --> components_AboutDialog_tsx["components/AboutDialog.tsx"]
  App --> components_AboutMeSettings_tsx["components/AboutMeSettings.tsx"]
  App --> components_AccountMenu_tsx["components/AccountMenu.tsx"]
  App --> components_AccountMove_tsx["components/AccountMove.tsx"]
  App --> components_ActivityPanel_tsx["components/ActivityPanel.tsx"]
  App --> components_ActivityRun_tsx["components/ActivityRun.tsx"]
  App --> components_ActivitySection_tsx["components/ActivitySection.tsx"]
  App --> components_AdminOnly_tsx["components/AdminOnly.tsx"]
  Library["library (338)"]
  App --> lib_activity_focus_ts["lib/activity-focus.ts"]
  App --> lib_activity_runs_ts["lib/activity-runs.ts"]
  App --> lib_activity_text_ts["lib/activity-text.ts"]
  App --> lib_activity_ts["lib/activity.ts"]
  App --> lib_admin_scope_ts["lib/admin-scope.ts"]
  App --> lib_ai_switch_ts["lib/ai-switch.ts"]
  App --> lib_analytics_allowlist_ts["lib/analytics-allowlist.ts"]
  App --> lib_analytics_ts["lib/analytics.ts"]
  State["state (25)"]
  App --> state_api_ts["state/api.ts"]
  App --> state_bot_patch_queue_ts["state/bot-patch-queue.ts"]
  App --> state_chat_error_ts["state/chat-error.ts"]
  App --> state_config_status_ts["state/config-status.ts"]
  App --> state_engine_install_ts["state/engine-install.ts"]
  App --> state_inbox_ts["state/inbox.ts"]
  App --> state_live_call_ts["state/live-call.ts"]
  App --> state_new_task_once_ts["state/new-task-once.ts"]
  Module["module (533)"]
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

## 3. Feature status

| Surface | Status | Test coverage |
| --- | --- | --- |
| Channels + multi-pin | shipped | `lib/channel-pins.test.ts` 17, `components/ChannelPins.dom.test.ts` 6 |
| Messages (phone-gated) | shipped | `components/MessagesPage.dom.test.ts` |
| Module dropdown | shipped | `components/WhiloModeToggle.dom.test.ts` |
| Upgrade ladder | shipped | `lib/upgrade-ladder.test.ts` 20 |

## 4. Non-test modules with no inbound import (1563 total, first 25)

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
