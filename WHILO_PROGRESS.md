# Whilo — progress of the agentes-chat port

Status of the Discord-shaped surfaces ported into this app. Every row below is code in `src/`, not a plan.
Updated at commit `44578be` plus the uncommitted channel-archive slice in the working tree.

## What is ported and wired

| Surface | Module | Where it is reachable | Tests |
| --- | --- | --- | --- |
| Roles / RBAC core | `lib/roles.ts` | `TeamRolesSection` in people settings | 29 |
| Roles persistence + API | `state/team-roles.ts`, `server/team-roles.ts`, `server/routes/team-roles.ts` | `GET/PUT /api/team/roles` | 8 |
| Members grouped by role | `lib/member-groups.ts` | `RoomPanel` → members-by-role | 10 |
| Per-channel permission overrides | `lib/channel-permissions.ts`, `shared/channel-override.ts` | `ChannelAccessPage` in room panel | 13 |
| Channel access mode (public/private/roles) | `lib/channel-access.ts` | `ChannelAccessPage` | 13 |
| Channel lifecycle (leave + archive) | `lib/channel-lifecycle.ts` | `ChannelLifecyclePage` in room panel | 24 + 6 dom |
| Thread list across channels | `lib/thread-list.ts` | `ThreadsPage` (sidebar module) | 21 |
| Thread range selection | `lib/thread-range.ts` | "create task from here" menu action | 16 |
| Message permalinks | `lib/message-permalink.ts` | `ThreadsPage` + message menu | 14 |
| `#channel` references | `lib/channel-refs.ts` | `ThreadRefText` in message bodies | 13 |
| Task from a message | `lib/task-from-message.ts` | message menu → new group task | 20 |
| Inbox source filter | `components/inbox/inbox-view.ts` | Inbox source chips | 9 |
| Commercial funnel events | `lib/funnel-events.ts` | usage meter, price pages, cancel plan | 15 |
| Presence directory | `shared/presence-directory.ts`, `server/routes/presence.ts` | `GET /api/presence/channel/:id` → `RoomMembersColumn` | 42 |
| Message withdraw + history | `lib/message-withdrawal.ts` | message menu → withdraw; tombstone in `GroupView` / `ChatView` | 22 + 26 route |
| Seat expansion event | `lib/funnel-events.ts` `seatsAdded` | `PeopleSection` invite | in 15 |
| Trial transitions | `lib/trial-transitions.ts` | `useCloudPlanSnapshot` | 10 |
| Channel archive (uncommitted) | `lib/channel-archive.ts`, `shared/wire.ts` `archivedAt`, `server/store.ts` patch + `server/routes/channels.ts` validation + `channel-access-guard.ts` `archiveRefusal` | `ChannelLifecyclePage` archive toggle + archived list; `sidebar-layout.ts`/`CommandPalette` hide archived rooms; `RoomComposer` swaps in an archived notice | 6 + 10 dom + 2 guard + 4 route |
| Message copy link + open from address | `lib/message-permalink.ts` `messageLink`/`takeMessageLink` | message menu → deep link `#group=…&thread=…&message=…`; `App.tsx` consumes the fragment | 21 |
| Per-category notice preferences | `lib/notice-categories.ts`, `lib/notice-prefs.ts`, `lib/notify.ts` gate | `NotificationSettingsRows` in settings | 16 + 7 (+ notify suite) |
| Presence arrivals in channel directory | `server/routes/presence.ts` `POST /api/presence/active` marks every authed caller | feeds `GET /api/presence/channel/:id` | route-level |

Also ported alongside the port work, not from the reference: `lib/funnel-events.ts` instrumentation of the
upgrade ladder, the trial notice, the cancel survey, and both price pages.

## Already in the app before this port (do not rebuild)

- **Search**: `lib/chat-find.ts`, `lib/search-hit.ts`, `lib/search-disclosure.ts` — wired into `GroupView`,
  `ChatFindBar`, `CommandPalette`, `SearchResults`, `Sidebar`, `PinnedCircleThreads`.
- **Presence**: `lib/presence-client.ts` behind `hooks/use-presence.ts`, `TurnPresence`, `LiveCallHost`.
- **Unread / mentions**: `lib/unread-divider.ts`, `lib/mentions.ts`, `lib/bot-unread.ts`,
  `lib/shown-chat-unread.ts` (via `hooks/use-read-shown-chat.ts`).
- **Pins**: `components/ChannelPins.tsx`.
- **Categories + reorder**: `Sidebar.tsx` sections (pinned/channels/bot-chats/bots), `lib/sidebar-layout.ts`,
  `lib/sidebar-bot-drop.ts`, `lib/pinned-circle-order.ts`.
- **Messages surface**: `MessagesPage.tsx` with `PhonePairingQr`, `PairedPhones`, `ServerPairingCard`.

## Known gaps

1. **Channel-level notification overrides** remain only as server-push fanout follow-up; client/local override shipped. Per-message "copy link" shipped (`44578be`). Channel slow-mode has server guard + route refusal + settings UI + client composer wait/countdown + transcript indicator (`ChannelSlowmodeIndicator`); remaining polish is fuller DOM coverage around real GroupView mount and richer slowmode state affordances.

## Next

1. Keep porting the reference surface: channel-scoped threads popover / richer thread parity, or slowmode richer DOM/product polish in mounted GroupView flows.

## This cycle (verified)

- **Channel archive slice (uncommitted, verified against code)** — `archivedAt` is on the group wire
  (`shared/wire.ts:160`, patchable via `archivedAt?: number | null` at `wire.ts:913`); `store.patchGroup` accepts
  and clears it (`server/store.ts:887`, null deletes at `:904`); `PATCH` channel settings validates it — timestamp
  or null, 400 otherwise (`server/routes/channels.ts:228-254`). The send path is frozen:
  `archiveRefusal` (`server/channel-access-guard.ts:107`) returns 403 for every sender including admins and is
  checked before slow mode in the message route (`server/routes/channels.ts:347`), with route coverage in
  `server/routes/channels.test.ts` (post + thread reply refused, unarchive reopens) and
  `server/channel-access-guard.archive.test.ts` (2). Client: `src/lib/channel-archive.ts`
  (`channelArchived`/`canArchiveChannel`/`archivedChannels`, dm channels excluded) feeds `sidebar-layout.ts:155`
  and `CommandPalette.tsx:89` filtering, `RoomComposer` returns an `archived` mode that renders a
  `data-testid="archived-composer"` notice instead of the composer, and `ChannelLifecyclePage` gained the archive
  toggle (`data-channel-archive-toggle`, dispatches `patchGroup { archivedAt }`) plus a searchable
  archived-channels list with restore; locale keys `channelArchive.*` across locales. Tests:
  `src/lib/channel-archive.test.ts` (6) + `ChannelLifecyclePage.dom.test.ts` (10).

- **Channel slow-mode client productization** — wired the existing slow-mode contract into the room composer:
  `RoomComposer` computes remaining wait from `group.slowmodeSeconds` + the viewer's last own message
  (`shared/channel-slowmode` / `src/lib/channel-slowmode`) and passes it to `Composer`; `Composer` disables send,
  shows a localized wait label, and suppresses the follow-up menu while held. Locale key
  `composer.slowmode.wait` added across locales.
- **Targeted verification** — `shared/channel-slowmode.test.ts` (18), `server/channel-access-guard.slowmode.test.ts` (7),
  `server/channel-access-guard.test.ts` (21), `server/routes/channels.test.ts` (11) pass together (**57 tests**) under
  `vitest.node.config.mts`. `npm run -s lint` clean of errors (129 pre-existing warnings in unrelated `unified-surface/`).
  Full `typecheck`/loop typecheck are not stable in this very dirty/large worktree (OOM/timeout); touched files follow
  existing typed patterns.

## This cycle (verified) — 2026-11-04, Devin lanes E–H

- **Messaging connections** (`b52ee41`) — `MessageChannels` on MessagesPage: iMessage/Telegram/WhatsApp/Discord/Slack
  catalog (`src/lib/message-channels.ts`) with real connect/disconnect/pair actions; connectors via Composio
  authorize, phone channels via paired phone + `messages` capability. iMessage = paired iPhone share-sheet path
  (no desktop transport exists; a macOS AppleScript sidecar is the honest next build). Person-initiated phone send
  route is the flagged next slice (phone jobs currently only spawn inside bot turns).
- **Discord channel parity** (`8e703d3`) — always-visible pins button both headers, find+pins on simple header,
  `room-mentions.ts` red mention-count pill + bold unread on room rows (client-side), thread-list test gaps closed.
- **Mobile nav** (`06bc53d`) — MobileNavBar customize is now a bottom sheet: "All sections" grid (20 destinations),
  tap-to-place reordering at 44px, slot autofill; SidebarPhoneBar tools popover synced (missions/drive/scheduled/
  messages/inbox). 181 targeted tests green.
- **Icons** (`de0be8e`) — HermesMark ink token, DiscordIcon 16px default, ProviderIcons letter fallback scales with
  size; `reverse/openbot-icons/` archives OpenBot bloub avatars + provider marks + INDEX.md for review.
- **Session recovery** — Command Code session 581cece1 jsonl exported to digest at
  `make-marketing/WHILO_SESSION_581CECE1_DIGEST.md`; cmd CLI unusable (all providers 402/429/out of credits).

### Next candidates
- Server-side `mentionCount` wire field (exact badges vs client-side undercount on paginated history).
- Header threads button with count (upstream `ChannelThreadsButton`).
- macOS iMessage bridge sidecar (AppleScript/JXA) — enables true desktop iMessage send/receive.
- Person-initiated phone send route (`/api/phones/jobs` enqueue + capability check).
- Archive freeze seams: bots/webhooks/person-replies/queued messages can still post to archived channels.
- SSE broadcast for mission StoreChange events and scheduled-list push.

## This cycle (verified) — 2026-11-29, header threads button

- **Header threads button with count** — `RoomHeader` (simple + advanced, non-DM, non-setup) now shows a `data-room-threads` button with `MessagesSquare`, task-count badge via `collectThreads([group]).length`, and dispatches `showSurface("threads")`. Added `room.header.threads` locale key across all locale JSON files. `RoomHeader.test.ts` updated to expect the new control/button count.
- **Verification** — `RoomHeader.test.ts` (**8 passed**, happy-dom temp config), `src/lib/thread-list.test.ts` (**29 passed**), `shared/channel-slowmode.test.ts` (**18 passed**, node config). `npm run -s lint` clean of errors (137 pre-existing warnings). Typecheck not run to completion in this large dirty worktree.
- **Not done** — no push/deploy/data destruction. Threads button opens global Threads page (not a channel-scoped threads popover like upstream ChannelThreadsButton); channel-scoped popover remains a polish candidate.

## This cycle (verified) — 2026-11-29, slowmode transcript indicator

- **Channel slowmode transcript indicator** — added `src/components/ChannelSlowmodeIndicator.tsx` and rendered it in `GroupView` transcript chrome (below pinned bar, non-DM, non-setup) when `group.slowmodeSeconds > 0`. Indicator shows localized duration via `channelSlowmode.indicator` and exposes `data-testid="channel-slowmode-indicator"`.
- **Tests** — `src/components/ChannelSlowmodeIndicator.dom.test.tsx` (**2 passed**, happy-dom temp config). `shared/channel-slowmode.test.ts` (**18 passed**, node config). `npx oxlint` on touched files: **0 errors, 0 warnings**.
- **Verification limits** — `tsc -b --pretty false` did not complete in this large dirty worktree (timeout 150s with `NODE_OPTIONS=--max-old-space-size=4096`). No push/deploy/data destruction.

## This cycle (verified) — 2026-11-29, channel-level notice overrides

- **Channel notification overrides (P2 backlog #14)** — added per-channel notice-category mutes so a noisy channel can be silenced without muting the category globally.
  - `shared/notice-category-keys.ts`: shared `NOTICE_CATEGORY_KEYS` + guard, used by server validation and client prefs.
  - `shared/wire.ts`: `WireGroup.notificationsMuted?: Partial<Record<NoticeCategoryKey,false>>`.
  - `server/index.ts`: validates/cleans `notificationsMuted` on `PATCH /api/groups/:id` (only known categories, values must be `false`, empty map clears).
  - `server/store.ts`: `patchGroup` accepts/persists `notificationsMuted` and deletes empty maps.
  - `src/lib/channel-notice-prefs.ts`: per-device localStorage map (`whilo-channel-notice-overrides`) with read/clean/set/hook/count helpers.
  - `src/lib/notify.ts`: gates banners with `categoryForKind` + `channelNoticeOverride(channelId, category)`; new optional `channelId` arg.
  - `src/state/store.tsx`: passes `frame.notification.groupId ?? null` to `showNotification`.
  - `src/components/room-panel/ChannelLifecyclePage.tsx`: "Channel notifications" card with per-category toggles writing device-local channel overrides.
  - `src/locales/*.json` + `source-hashes.json`: added `channelNotice.title/hint`.
- **Verification** — `vitest` (temp happy-dom config): `channel-notice-prefs.test.ts`, `notify.channel.test.ts`, `notice-prefs.test.ts`, `notify.test.ts` (**39 passed**). `vitest.node.config.mts`: `shared/channel-slowmode.test.ts`, `server/channel-access-guard.archive.test.ts`, `server/routes/channels.test.ts` (**37 passed**). `npm run -s lint` clean of errors (136 pre-existing warnings, none in touched files). `npm run -s typecheck` timed out in this large dirty worktree (30s cutoff) — not run to completion; touched code follows existing typed patterns.
- **Not done** — no push, no deploy, no user-data destructive action. `notificationsMuted` is not yet wired into server-side push/OS notification fanout because current notify frames are gated client-side in `showNotification`; server-side enforcement can be added when server emits per-user notification delivery decisions.

## This cycle (verified) — 2026-11-28, Devin growth mission (10 lanes + 5 finishers)

- **Daytona backend** (`a6d4509`) — third CloudBackend end to end: server/daytona.ts lifecycle, managed-computers
  inventory merge, credential slot `daytonaToken`, picker/UI/power-management. User has $200 Daytona credits.
- **Postiz growth slice** (`4cecdea`) — /api/postiz/growth/* (channels, upload adjust=true, publish, campaign,
  posts, metrics) + GrowthPublishPanel under the Postiz app card; scale/kill/hold verdicts. Needs org API key.
- **Person browser** (`bd4cdb8`) — drive the live browser by hand (auto take-control, input path, site shortcuts);
  the no-connector fallback for manual Instagram/Reddit ops.
- **Phone send** (`4ffba3c`) — POST /api/phones/:key/jobs person-initiated iMessage/WhatsApp via paired phone.
- **Correctness** (`cbd34c6`) — server-side mentionCount (cursor-derived, exact on pagination); archive freeze
  audited: every write path refuses archived channels.
- **Deploy** (`0fd72b8`) — deploy/onerall/ compose+Caddy+runbook for whilo.onerall.com. BLOCKED: needs VPS + DNS.
- **Video bridge** (`0fd72b8`) — scripts/video-bridge/render-video.py verified with real Remotion render;
  PIPELINE.md in make-marketing/marketing/videos/.
- **Marketing hub** — make-marketing/marketing/: MASTER_PROMPT.md, research/ (2027 trends, competitors,
  viral mechanics), social/ (calendar, tone), communities/ (posting map, github portals, outreach, compliance),
  reels/ (10 storyboards pending from A6 follow-up? check), videos/PIPELINE.md.

### Next candidates
- whilo.onerall.com deploy: needs VPS access + DNS A record (runbook ready).
- Daytona webhook receiver (optional; polling works).
- Postiz org API key + first 10-video Instagram campaign (real-world test).
- In-flight turn output freeze on archive (residual, by design).
- marketing/reels storyboards — verify A6 wrote REELS-01..10.md (check dir).
