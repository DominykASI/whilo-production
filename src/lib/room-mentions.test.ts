import { describe, expect, it } from "vitest";
import type { WireMessage } from "../../shared/wire";
import { roomMentionCount } from "./room-mentions";

const msg = (id: string, text: string | undefined, extra: Partial<WireMessage> = {}): WireMessage =>
  ({ id, role: "user", text, ...extra }) as WireMessage;

/** The reader's own line: `fromPerson` in the divider's terms, so it anchors the unread cursor. */
const mine = (id: string, text = "hi") => msg(id, text, { role: "user" });
/** An incoming line (a bot's reply or a teammate's relayed ask) that can carry a tag. */
const incoming = (id: string, text: string) => msg(id, text, { role: "bot" });

const scan = (messages: WireMessage[], extra: Partial<Parameters<typeof roomMentionCount>[0]> = {}) =>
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

  it("counts the @you tag, case-insensitively, only past the read cursor", () => {
    const messages = [mine("m0"), incoming("m1", "ping @YOU"), incoming("m2", "@you")];
    expect(scan(messages)).toBe(2);
    expect(scan(messages, { lastReadMessageId: "m1" })).toBe(1);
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

  it("does not count a longer name that only starts with the tag", () => {
    const messages = [mine("m0"), incoming("m1", "@Anastasia hi"), incoming("m2", "@Ana!")];
    // "@Ana!" ends on punctuation: a boundary, so it counts; "@Anastasia" does not.
    expect(scan(messages)).toBe(1);
  });

  it("lets a longer bot name win over the person's tag", () => {
    const messages = [mine("m0"), incoming("m1", "@Ana Bot over here")];
    expect(scan(messages, { botNames: ["Ana Bot"] })).toBe(0);
    expect(scan(messages, { botNames: [] })).toBe(1);
  });

  it("counts @everyone in a room but not when everyone is off", () => {
    const messages = [
      mine("m0"),
      incoming("m1", "@everyone standup"),
      incoming("m2", "@everyoneelse nope"),
      incoming("m3", "@devs bug"),
    ];
    expect(scan(messages)).toBe(1);
    expect(scan(messages, { everyone: false })).toBe(0);
  });

  it("anchors on the last message the person wrote when there is no read cursor", () => {
    const messages = [incoming("bot-1", "@Ana early"), mine("me"), incoming("bot-2", "@Ana late")];
    expect(scan(messages)).toBe(1);
  });

  it("returns zero for an empty or fully read conversation", () => {
    expect(scan([], { lastReadMessageId: "x" })).toBe(0);
    const messages = [mine("m0"), incoming("m1", "@Ana"), incoming("m2", "done")];
    expect(scan(messages, { lastReadMessageId: "m2" })).toBe(0);
  });

  it("trusts the server's count over the loaded page when the wire carries one", () => {
    // Only the tail is loaded: the local scan sees one tag, the server counted five across the transcript.
    const messages = [mine("m9"), incoming("m10", "@Ana")];
    expect(scan(messages, { serverCount: 5 })).toBe(5);
    expect(scan(messages, { serverCount: 0 })).toBe(0);
  });
});
