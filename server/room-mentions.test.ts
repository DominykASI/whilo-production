import { describe, expect, it } from "vitest";

import { roomMentionCount, type RoomMentionLine } from "./room-mentions.ts";

const msg = (id: string, text: string | undefined, extra: Partial<RoomMentionLine> = {}): RoomMentionLine =>
  ({ id, role: "user", text, ...extra }) as RoomMentionLine;

/** The reader's own line: `fromPerson` in the divider's terms, so it anchors the unread cursor. */
const mine = (id: string, text = "hi") => msg(id, text, { role: "user" });
/** An incoming line (a bot's reply or a teammate's relayed ask) that can carry a tag. */
const incoming = (id: string, text: string) => msg(id, text, { role: "bot" });

const scan = (messages: RoomMentionLine[], extra: Partial<Parameters<typeof roomMentionCount>[0]> = {}) =>
  roomMentionCount({ messages, profileName: "Ana", ...extra });

describe("roomMentionCount", () => {
  it("counts unread messages that tag the reader by profile name", () => {
    const messages = [
      mine("read", "hey @Ana"),
      incoming("unread-1", "@Ana can you look?"),
      incoming("unread-2", "no tag here"),
      incoming("unread-3", "again @Ana thanks"),
    ];
    expect(scan(messages, { lastReadMessageId: "read" })).toBe(2);
  });

  it("counts the @you tag and @everyone past the read cursor, and resets when the cursor moves", () => {
    const messages = [mine("m0"), incoming("m1", "ping @YOU"), incoming("m2", "@everyone standup"), incoming("m3", "@everyoneelse nope")];
    expect(scan(messages)).toBe(2);
    expect(scan(messages, { lastReadMessageId: "m1" })).toBe(1);
    expect(scan(messages, { lastReadMessageId: "m3" })).toBe(0);
    expect(scan(messages, { everyone: false })).toBe(1);
  });

  it("ignores tags inside code, matching the renderer's prose mask", () => {
    const messages = [
      mine("m0"),
      incoming("m1", "use `@Ana` literally"),
      incoming("m2", "```\n@Ana\n```"),
      incoming("m3", "real @Ana"),
    ];
    expect(scan(messages)).toBe(1);
  });

  it("lets a longer bot name win over the person's tag", () => {
    const messages = [mine("m0"), incoming("m1", "@Ana Bot over here")];
    expect(scan(messages, { botNames: ["Ana Bot"] })).toBe(0);
    expect(scan(messages, { botNames: [] })).toBe(1);
  });

  it("anchors on the last message a person wrote when there is no read cursor", () => {
    const messages = [incoming("bot-1", "@Ana early"), mine("me"), incoming("bot-2", "@Ana late")];
    expect(scan(messages)).toBe(1);
  });

  it("does not count a peer's relayed line as the person's own cursor anchor", () => {
    const peer = msg("peer", "[From @Bot (bot) · message]\n@Ana hi", { peerAsk: { botId: "b1", name: "Bot" } });
    const messages = [peer, incoming("bot-2", "@Ana late")];
    // With no cursor and no real person line, everything is unread.
    expect(scan(messages)).toBe(2);
  });

  it("returns zero for an empty or fully read conversation", () => {
    expect(scan([], { lastReadMessageId: "x" })).toBe(0);
    const messages = [mine("m0"), incoming("m1", "@Ana"), incoming("m2", "done")];
    expect(scan(messages, { lastReadMessageId: "m2" })).toBe(0);
  });
});
