# Whilo backlog

Ordered by impact. Each item is a full vertical slice: schema → server → client → UI → tests.
State of the port is in `WHILO_PROGRESS.md`.

## P0 — correctness of what is already shipped

### 1. Enforce `channelOverrides` on the server read path
`lib/channel-permissions.ts` resolves a verdict per person and is fully tested, and `ChannelAccessPage`
writes overrides through `PUT` on the group. Nothing on the server reads them back to filter a thread.

- `server/`: when a member loads a thread, compute their verdict from `group.channelOverrides` +
  their role ids and drop messages in categories they cannot `read`.
- Return the verdict alongside the thread so the client can hide the composer instead of failing on send.
- Tests: a denied member sees no messages from that category; an allowed one does; `administrator` bypasses.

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

### ~~6. Channel categories~~ — already shipped
`Sidebar.tsx` groups into pinned/channels/bot-chats/bots with `sidebar.section.*` labels and a move-to
menu. Nothing to port.

### ~~7. Drag-to-reorder channels~~ — already shipped
`lib/sidebar-layout.ts` + `lib/sidebar-bot-drop.ts` persist placement; `lib/pinned-circle-order.ts`
orders the pinned circle. Nothing to port.

## Do not rebuild

Search, presence pings, unread/mentions, pins, permalinks, find-in-chat are already implemented and wired.
See the "Already in the app" section of `WHILO_PROGRESS.md`.