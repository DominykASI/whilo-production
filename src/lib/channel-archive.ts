// Channel archiving: a room put away keeps its transcript, members and tasks but leaves the sidebar until someone
// brings it back. The flag is `archivedAt` on the group — epoch ms while archived, absent or null while live — the
// same shape the per-thread archive uses, one level up. Ported from agentes-chat's archiveChannel/unarchiveChannel,
// where the archive is a timestamp and the list is "latest first".

/** Whether this channel is currently archived. */
export function channelArchived(channel: { archivedAt?: number | null }): boolean {
  return channel.archivedAt !== undefined && channel.archivedAt !== null;
}

/** Only user channels archive: a bot-to-bot channel is a conversation, not a room to put away. */
export function canArchiveChannel(channel: { dm?: boolean }): boolean {
  return channel.dm !== true;
}

/** The archived channels, most recently archived first — the order the archive list reads. */
export function archivedChannels<T extends { archivedAt?: number | null }>(channels: readonly T[]): T[] {
  return channels
    .filter(channelArchived)
    .sort((a, b) => (b.archivedAt ?? 0) - (a.archivedAt ?? 0));
}
