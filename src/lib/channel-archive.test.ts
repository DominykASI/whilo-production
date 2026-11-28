import { describe, expect, it } from "vitest";

import { archivedChannels, canArchiveChannel, channelArchived } from "@/lib/channel-archive";

describe("channelArchived", () => {
  it("is false while the channel is live", () => {
    expect(channelArchived({})).toBe(false);
    expect(channelArchived({ archivedAt: null })).toBe(false);
    expect(channelArchived({ archivedAt: undefined })).toBe(false);
  });

  it("is true once archivedAt carries a timestamp", () => {
    expect(channelArchived({ archivedAt: 0 })).toBe(true);
    expect(channelArchived({ archivedAt: 1_700_000_000_000 })).toBe(true);
  });
});

describe("canArchiveChannel", () => {
  it("allows user channels and refuses bot-to-bot ones", () => {
    expect(canArchiveChannel({})).toBe(true);
    expect(canArchiveChannel({ dm: false })).toBe(true);
    expect(canArchiveChannel({ dm: true })).toBe(false);
  });
});

describe("archivedChannels", () => {
  const room = (id: string, archivedAt?: number | null) => ({ id, name: id, archivedAt });

  it("keeps only archived channels, newest first", () => {
    const rooms = [room("live"), room("old", 10), room("new", 30), room("mid", 20), room("cleared", null)];
    expect(archivedChannels(rooms).map((r) => r.id)).toEqual(["new", "mid", "old"]);
  });

  it("returns an empty list when nothing is archived", () => {
    expect(archivedChannels([room("a"), room("b", null)])).toEqual([]);
  });

  it("does not reorder the caller's array", () => {
    const rooms = [room("old", 10), room("new", 30)];
    archivedChannels(rooms);
    expect(rooms.map((r) => r.id)).toEqual(["old", "new"]);
  });
});
