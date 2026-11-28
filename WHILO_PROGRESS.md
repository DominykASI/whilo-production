# Whilo — progress of the agentes-chat port

Status of the Discord-shaped surfaces ported into this app. Every row below is code in `src/`, not a plan.
Updated at commit `5b32435`.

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

1. **`channels.ts` has no route-level test.** The refusal math, the withdrawal predicate and the read key are all
   covered in libs and in `channel-access-guard.test.ts`, but the route wiring itself is only exercised by
   `tsc`. A small harness over `channels.ts` is the remaining hole.

## Next

1. A `channels.ts` route harness (the last untested seam).
2. Keep porting the reference surface: per-message "copy link", channel slow-mode, and channel-level
   notification overrides are the next Discord features not yet present.

## This cycle (verified)

- **`read` channel key** — `shared/channel-override.ts` CHANNEL_KEYS, base permission for everyone, resolved
  through the same precedence as the other keys. `server/channel-access-guard.ts` returns a 403 from the
  channel-task switch when read is denied; `callerVerdict` now reports `read`.
- **Client enforcement** — `RoomComposer` gained a `noRead` mode (returns nothing, no transcript to write under)
  and `GroupView` renders `RoomReadBlocked` in place of the conversation when `callerKeys.read === false`.
- Tests: `server/channel-access-guard.test.ts` (21) and `RoomComposer.dom.test.tsx` (12) cover the new key and
  both denial orders; `ChannelAccessPage.dom.test.tsx` counts against `CHANNEL_KEYS.length` instead of a
  hardcoded 3. Client + server typecheck and oxlint clean.
