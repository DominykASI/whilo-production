# Whilo — progress of the agentes-chat port

Status of the Discord-shaped surfaces ported into this app. Every row below is code in `src/`, not a plan.
Updated at commit `f4108be`.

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

Also ported alongside the port work, not from the reference: `lib/funnel-events.ts` instrumentation of the
upgrade ladder, the trial notice, the cancel survey, and both price pages.

## Already in the app before this port (do not rebuild)

- **Search**: `lib/chat-find.ts`, `lib/search-hit.ts`, `lib/search-disclosure.ts` — wired into `GroupView`,
  `ChatFindBar`, `CommandPalette`, `SearchResults`, `Sidebar`, `PinnedCircleThreads`.
- **Presence**: `lib/presence-client.ts` behind `hooks/use-presence.ts`, `TurnPresence`, `LiveCallHost`.
- **Unread / mentions**: `lib/unread-divider.ts`, `lib/mentions.ts`, `lib/bot-unread.ts`,
  `lib/shown-chat-unread.ts` (via `hooks/use-read-shown-chat.ts`).
- **Pins**: `components/ChannelPins.tsx`.

## Known gaps

1. **Server has no presence directory.** `presence-client` posts, but nothing exposes who else is online to a
   channel member. Presence shows local turns only.
2. **`channelOverrides` is validated but not enforced on read.** The permission resolver in `lib/channel-permissions.ts`
   is correct and tested; the server does not yet filter a thread's messages by the resolved verdict.
3. **No seat/plan-quantity event.** `seat_expansion` is absent from the funnel inventory.
4. **`trial_started` / `trial_converted`** exist only as `app_snapshot.cloud_trial` booleans.

## Next

Enforce `channelOverrides` on the server read path (gap 2), then add the presence directory (gap 1).