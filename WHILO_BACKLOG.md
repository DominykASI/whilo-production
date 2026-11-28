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

### 2. Presence directory
`hooks/use-presence.ts` posts `POST /api/presence/active`; no route tells a member who else is online.

- `server/routes/presence.ts`: keep last-seen per member key, expose `GET /api/presence/channel/:groupId`.
- Expire after 2× `PRESENCE_MIN_INTERVAL_MS`.
- Feed `RoomMembersColumn` so the role groups show real online dots rather than local turns.
- Tests: fresh ping counts, stale ping expires, a member never sees a channel they cannot access.

## P1 — commercial

### 3. `seat_expansion` event
`ManageMembersPanel` already emits `room_members_changed {members, added, removed}`. Add a plan-quantity
event so seat growth is measurable against MRR, through `lib/funnel-events.ts`.

### 4. `trial_started` / `trial_converted` / `trial_ended`
Trial state exists in `lib/cloud-plan.ts` (`trialRunning`, `CloudTrialView`). Emit transitions once per
state change, keyed on `resetsAt` so a restart does not double-count.

## P2 — deeper Discord parity

### 5. Message editing and deletion, with history
Reference has edit history; Whilo has neither edit nor delete on a sent message.

### 6. Channel categories
Group channels into collapsible categories in the sidebar. Purely client-side against the existing
group list — no server change needed.

### 7. Drag-to-reorder channels
Persist an `order` on the group, following the `sidebar-sections` pattern.

## Do not rebuild

Search, presence pings, unread/mentions, pins, permalinks, find-in-chat are already implemented and wired.
See the "Already in the app" section of `WHILO_PROGRESS.md`.