# Whilo backlog

Ordered by impact. Each item is a full vertical slice: schema → server → client → UI → tests.
State of the port is in `WHILO_PROGRESS.md`.

## P0 — correctness of what is already shipped

### ~~1. Enforce `channelOverrides` on the server read path~~ — done (`43d0c6a`, `08c7885`)
The resolver lives in `shared/channel-override.ts` + `server/channel-access-guard.ts`, which refuses a denied send
(403) and now a denied read, and the channel wire carries `callerKeys` so the client
hides the composer (`RoomComposer` `blocked`/`noRead`) and the transcript (`RoomReadBlocked`).

`read` is a full key: base for everyone, overridable per role/person, an owner keeps it. A `deny` on `read`
closes the transcript instead of returning an empty conversation.

### ~~2. Presence directory~~ — done (`89d511c`)
`shared/presence-directory.ts` + `GET /api/presence/channel/:id`, gated by channel visibility; read by
`state/channel-presence.ts` and fed into `RoomMembersColumn`. 42 tests over the directory, route, and hook.

## P1 — commercial

### ~~3. `seat_expansion` event~~ — done (`6943e29`)
`PeopleSection` says `seats_added` on an invite that was not already on the list.

### ~~4. `trial_started` / `trial_converted` / `trial_ended`~~ — done (`6943e29`)
`lib/trial-transitions.ts` says each transition once, keyed on the trial's `endsAt`, from
`useCloudPlanSnapshot`. 10 tests.

## P2 — deeper Discord parity

### ~~5. Message withdraw, with history~~ — done (`5b32435`)
Edit already existed. Withdraw is now a tombstone: the words leave storage, the row stays in the tree so
replies never dangle, and `editHistory` / `deletedAt` are on the wire. Routes for bot chats and channels;
`mayWithdraw` hides the action on rows that cannot be taken back. 26 route tests + 22 lib tests.

### ~~15. Header threads button with count~~ — done (this cycle)
`RoomHeader` now shows a threads button (`data-room-threads`, `MessagesSquare`) in both simple and advanced
modes for non-DM, non-setup rooms. It displays the channel task count badge and dispatches
`showSurface("threads")` to open the global Threads page. Locale key `room.header.threads` added across locales.
`RoomHeader.test.ts` updated for the new control.

### ~~6. Channel categories~~ — already shipped
`Sidebar.tsx` groups into pinned/channels/bot-chats/bots with `sidebar.section.*` labels and a move-to
menu. Nothing to port.

### ~~7. Drag-to-reorder channels~~ — already shipped
`lib/sidebar-layout.ts` + `lib/sidebar-bot-drop.ts` persist placement; `lib/pinned-circle-order.ts`
orders the pinned circle. Nothing to port.

### ~~8. `channels.ts` route harness~~ — done (previous cycle)
`server/routes/channels.test.ts` covers the live route seam with a lightweight `RouteContext` harness:
read-denied task switch, slow-mode 429, message post permission refusal, withdraw ownership, task create/delete
edge, and personal room-read. The refusal math remains covered by `server/channel-access-guard*.test.ts`.

### ~~9. Channel slow-mode baseline~~ — done (this cycle)
Server guard/route refusal and settings UI were present; this cycle wired client productization:
`RoomComposer` computes per-viewer wait from `group.slowmodeSeconds` + own last message via
`shared/channel-slowmode`, and `Composer` disables send / shows localized wait / hides follow-up menu while held.
Targeted slowmode + channel guard/route tests: 57 passing.

### ~~10. Channel archive~~ — done (uncommitted in the working tree)
`archivedAt` on the group wire, `store.patchGroup` persistence, `PATCH` channel-settings validation
(timestamp or null), `archiveRefusal` 403 on the send path for everyone including admins (checked before slow
mode), sidebar + command-palette filtering, `ChannelLifecyclePage` archive/unarchive + archived list, and a
`RoomComposer` archived notice in place of the composer. Tests: `channel-archive.test.ts` (6),
`ChannelLifecyclePage.dom.test.ts` (10), `channel-access-guard.archive.test.ts` (2), archive cases in
`server/routes/channels.test.ts`.

### ~~11. Per-category notification preferences~~ — done (`a70f9bd`)
`lib/notice-categories.ts` maps every `NotifyKind` onto five categories with a total-coverage invariant;
`lib/notice-prefs.ts` persists the choice; `notify.ts` drops muted banners; `NotificationSettingsRows` exposes
one switch per category.

### ~~12. Message copy link + open from address~~ — done (`44578be`)
Message menu "Copy link to message" builds `messageLink` (`#group=…&thread=…&message=…`); `App.tsx` +
`takeMessageLink` in `lib/message-permalink.ts` select the channel, switch to the thread, focus the row and clear
the fragment. This closes the copy-link polish gap.

### ~~13. Presence arrivals in the channel directory~~ — done (`7ea578f`)
`POST /api/presence/active` marks every authenticated caller present so `GET /api/presence/channel/:id` sees
teammates, not just the machine owner.

### ~~14. Channel-level notification overrides~~ — done (this cycle)
`notificationsMuted` on the group wire (`shared/wire.ts`) stores per-channel notice-category mutes (keys from the
shared category set, value `false`). Server: `server/index.ts` validates/cleans it on `PATCH /api/groups/:id`;
`server/store.ts` persists it and clears empty maps. Client: `src/lib/channel-notice-prefs.ts` keeps a per-device
override map in localStorage, `src/lib/notify.ts` gates banners by `channelId + category`, and `store.tsx` passes
`frame.notification.groupId` to `showNotification`. UI: `ChannelLifecyclePage` gained a "Channel notifications" card
with per-category toggles. Tests: `src/lib/channel-notice-prefs.test.ts`, `src/lib/notify.channel.test.ts`.

## Do not rebuild

Search, presence pings, unread/mentions, pins, permalinks, find-in-chat are already implemented and wired.
See the "Already in the app" section of `WHILO_PROGRESS.md`.