import type { GroupTask } from "../../shared/wire.ts";

/**
 * The part of a channel this list reads. Structural, not `WireGroup`, so the store's richer `Group` (which carries
 * `null` where the wire has `undefined`) satisfies it without a cast.
 */
export interface ThreadChannel {
  id: string;
  name: string;
  threadId: string;
  memberIds: readonly string[];
  dm?: boolean;
  working?: boolean;
  busyBotId?: string | null;
  tasks?: readonly GroupTask[];
}

/**
 * The tabs a global "Threads" surface offers, taken from the reference's tab
 * set: Whilo's `GroupTask` only tells archived from live (`archivedAt`), with
 * no closed/mission state to split on, so the reference's working/closed/
 * missions tabs — all of which read an unarchived thread — fold into `active`.
 */
export const THREAD_TABS = ["active", "archived", "all"] as const;

export type ThreadTab = (typeof THREAD_TABS)[number];

/** One flattened thread row, ready to be drawn outside the channel it lives in. */
export interface ThreadListItem {
  groupId: string;
  groupName: string;
  threadId: string;
  title: string;
  /** Newest activity, epoch ms: `updatedAt`, with `createdAt` as the fallback. */
  at: number;
  archived: boolean;
  /** A turn is running here now: the task's own flag, else the room's for the room's active thread. */
  working: boolean;
  /** The member speaking or generating in this thread, if any. */
  busyBotId: string | null;
  /** The room's members, so a row can be labelled without the store. */
  memberIds: readonly string[];
  /** A card in this thread waits on the person. */
  waitingOnYou: boolean;
  /** The person pinned this thread above the update-ordered list. */
  pinned: boolean;
}

function itemOf(group: ThreadChannel, task: GroupTask): ThreadListItem {
  // A task that reports its own flags wins; the room's flags only stand in for the room's active thread.
  const own = task.working !== undefined || task.busyBotId !== undefined;
  const active = task.threadId === group.threadId;
  const busyBotId = own ? task.busyBotId : active ? group.busyBotId : undefined;
  return {
    groupId: group.id,
    groupName: group.name,
    threadId: task.threadId,
    title: task.title.trim(),
    at: task.updatedAt ?? task.createdAt,
    // Present, not truthy: a task stored with archivedAt: 0 is archived.
    archived: task.archivedAt !== undefined,
    working: own ? Boolean(task.working || task.busyBotId) : active && Boolean(group.working || group.busyBotId),
    busyBotId: busyBotId ?? null,
    memberIds: group.memberIds,
    waitingOnYou: task.activity === "waiting-on-you",
    pinned: task.pinned === true,
  };
}

/** Every task of every room (DMs excluded; they are one conversation, not a list), newest activity first. */
export function collectThreads(groups: readonly ThreadChannel[]): ThreadListItem[] {
  const items: ThreadListItem[] = [];
  for (const group of groups) {
    if (group.dm) continue;
    for (const task of group.tasks ?? []) items.push(itemOf(group, task));
  }
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => b.item.at - a.item.at || a.index - b.index)
    .map((entry) => entry.item);
}

export interface ThreadFilterOptions {
  tab: ThreadTab;
  /** Case-insensitive match on the row's title or its channel's name. */
  query?: string;
  /** Only the threads of this channel. */
  groupId?: string;
}

export function filterThreads(items: readonly ThreadListItem[], options: ThreadFilterOptions): ThreadListItem[] {
  const needle = options.query?.trim().toLowerCase() ?? "";
  return items.filter((item) => {
    if (options.tab === "active" && item.archived) return false;
    if (options.tab === "archived" && !item.archived) return false;
    if (options.groupId !== undefined && item.groupId !== options.groupId) return false;
    if (!needle) return true;
    return item.title.toLowerCase().includes(needle) || item.groupName.toLowerCase().includes(needle);
  });
}

export interface ThreadChannelGroup {
  groupId: string;
  groupName: string;
  items: ThreadListItem[];
}

/** The rows by channel: channels in the order they first appear, each channel's rows keeping the list's order. */
export function groupThreads(items: readonly ThreadListItem[]): ThreadChannelGroup[] {
  const groups = new Map<string, ThreadChannelGroup>();
  for (const item of items) {
    const group = groups.get(item.groupId);
    if (group) group.items.push(item);
    else groups.set(item.groupId, { groupId: item.groupId, groupName: item.groupName, items: [item] });
  }
  return [...groups.values()];
}

export function countsOf(items: readonly ThreadListItem[]): Record<ThreadTab, number> {
  let archived = 0;
  for (const item of items) if (item.archived) archived += 1;
  return { active: items.length - archived, archived, all: items.length };
}
