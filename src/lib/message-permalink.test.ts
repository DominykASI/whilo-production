import { describe, expect, it } from "vitest";
import { messageLink, parseMessageLink, sameMessage, takeMessageLink, type MessagePermalink } from "@/lib/message-permalink";

const ids: MessagePermalink = { groupId: "g1", threadId: "t1", messageId: "m1" };

describe("messageLink", () => {
  it("builds a relative link with the three ids in its hash", () => {
    expect(messageLink(ids)).toBe("/app#group=g1&thread=t1&message=m1");
  });

  it("percent-encodes each id", () => {
    expect(messageLink({ groupId: "a b", threadId: "x&y", messageId: "#1" })).toBe(
      "/app#group=a%20b&thread=x%26y&message=%231",
    );
  });
});

describe("parseMessageLink", () => {
  it("reads the ids out of the relative link", () => {
    expect(parseMessageLink("/app#group=g1&thread=t1&message=m1")).toEqual(ids);
  });

  it("reads the ids out of a full URL", () => {
    expect(parseMessageLink("https://whilo.onerall.com/app#group=g1&thread=t1&message=m1")).toEqual(ids);
  });

  it("reads the ids out of a bare hash", () => {
    expect(parseMessageLink("#group=g1&thread=t1&message=m1")).toEqual(ids);
  });

  it("reads the ids out of a query string", () => {
    expect(parseMessageLink("group=g1&thread=t1&message=m1")).toEqual(ids);
    expect(parseMessageLink("?group=g1&thread=t1&message=m1")).toEqual(ids);
  });

  it("decodes the percent-encoded ids", () => {
    expect(parseMessageLink("/app#group=a%2Fb&thread=x%26y&message=ol%C3%A1%20mundo")).toEqual({
      groupId: "a/b",
      threadId: "x&y",
      messageId: "olá mundo",
    });
  });

  it("returns null when an id is missing", () => {
    expect(parseMessageLink("/app#group=g1&thread=t1")).toBeNull();
    expect(parseMessageLink("/app#group=g1&message=m1")).toBeNull();
    expect(parseMessageLink("/app#thread=t1&message=m1")).toBeNull();
  });

  it("returns null when an id is empty", () => {
    expect(parseMessageLink("/app#group=&thread=t1&message=m1")).toBeNull();
    expect(parseMessageLink("/app#group=g1&thread=&message=m1")).toBeNull();
    expect(parseMessageLink("/app#group=g1&thread=t1&message=")).toBeNull();
  });

  it("returns null for garbage", () => {
    expect(parseMessageLink("")).toBeNull();
    expect(parseMessageLink("hello there")).toBeNull();
    expect(parseMessageLink("https://whilo.onerall.com/app")).toBeNull();
    expect(parseMessageLink("/app#group=g1&thread=t1&message=m1&extra=2")).not.toBeNull();
    expect(parseMessageLink("/app#nope=g1")).toBeNull();
  });

  it("returns null when the percent encoding is malformed", () => {
    expect(parseMessageLink("/app#group=g1&thread=t1&message=100%")).toBeNull();
    expect(parseMessageLink("/app#group=%2&thread=t1&message=m1")).toBeNull();
  });
});

describe("sameMessage", () => {
  it("is true for the same three ids", () => {
    expect(sameMessage(ids, { groupId: "g1", threadId: "t1", messageId: "m1" })).toBe(true);
  });

  it("is false when any id differs", () => {
    expect(sameMessage(ids, { groupId: "g2", threadId: "t1", messageId: "m1" })).toBe(false);
    expect(sameMessage(ids, { groupId: "g1", threadId: "t2", messageId: "m1" })).toBe(false);
    expect(sameMessage(ids, { groupId: "g1", threadId: "t1", messageId: "m2" })).toBe(false);
  });
});

describe("round trip", () => {
  const nasty = [
    { groupId: "a/b", threadId: "x&y", messageId: "#1" },
    { groupId: "olá mundo", threadId: "100%", messageId: "a=b" },
    { groupId: "g/& =#?", threadId: "+ 100% done", messageId: "日本語 📎" },
  ];

  it("keeps ids with /, &, #, =, spaces and unicode unchanged", () => {
    for (const permalink of nasty) expect(parseMessageLink(messageLink(permalink))).toEqual(permalink);
  });
});

describe("takeMessageLink", () => {
  it("reads the link and clears the three keys from the address", () => {
    expect(takeMessageLink("https://host/app#group=g1&thread=t1&message=m1")).toEqual({ permalink: ids, rest: "/app" });
  });

  it("keeps an unrelated fragment key", () => {
    expect(takeMessageLink("https://host/app#group=g1&thread=t1&message=m1&tab=files")).toEqual({
      permalink: ids,
      rest: "/app#tab=files",
    });
  });

  it("leaves the query string alone", () => {
    expect(takeMessageLink("https://host/app?signup=1#group=g1&thread=t1&message=m1")).toMatchObject({ rest: "/app?signup=1" });
  });

  it("is null when the address carries no message link", () => {
    expect(takeMessageLink("https://host/app")).toBeNull();
    expect(takeMessageLink("https://host/app?signup=1")).toBeNull();
    expect(takeMessageLink("https://host/app#group=g1&thread=t1")).toBeNull();
  });

  it("is null when the percent encoding is malformed", () => {
    expect(takeMessageLink("https://host/app#group=g1&thread=t1&message=100%")).toBeNull();
  });

  it("is null for an address that cannot be parsed", () => {
    expect(takeMessageLink("::::not a url")).toBeNull();
  });

  it("round-trips the link messageLink builds", () => {
    const taken = takeMessageLink(`https://host${messageLink({ groupId: "a/b", threadId: "x&y", messageId: "#1" })}`);
    expect(taken?.permalink).toEqual({ groupId: "a/b", threadId: "x&y", messageId: "#1" });
  });
});
