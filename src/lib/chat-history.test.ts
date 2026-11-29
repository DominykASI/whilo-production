import { describe, expect, it } from "vitest";
import { chatHistoryShortcut, createChatHistory, type ChatHistoryEntry } from "./chat-history";

const bot = (id: string): ChatHistoryEntry => ({ kind: "bot", id });
const group = (id: string): ChatHistoryEntry => ({ kind: "group", id });
const allExist = () => true;

describe("createChatHistory", () => {
  it("records chats in order and walks back and forward", () => {
    const history = createChatHistory(allExist);
    expect(history.previous()).toBeUndefined();
    expect(history.next()).toBeUndefined();

    history.record(bot("a"), null);
    history.record(group("room"), null);
    history.record(bot("b"), null);

    expect(history.previous()).toEqual(group("room"));
    expect(history.next()).toBeUndefined();

    // Back lands on "room"; the record that opens it keeps Forward alive.
    const back = history.nearest(-1);
    expect(history.entryAt(back)).toEqual(group("room"));
    history.record(group("room"), back);
    expect(history.next()).toEqual(bot("b"));
    expect(history.previous()).toEqual(bot("a"));
  });

  it("does not record the same chat twice", () => {
    const history = createChatHistory(allExist);
    history.record(bot("a"), null);
    history.record(bot("a"), null);
    expect(history.nearest(-1)).toBe(-1);
    expect(history.entryAt(1)).toBeUndefined();
  });

  it("drops forward entries when a new chat opens after Back", () => {
    const history = createChatHistory(allExist);
    history.record(bot("a"), null);
    history.record(bot("b"), null);
    history.record(bot("c"), null);
    history.record(bot("b"), history.nearest(-1));
    history.record(bot("d"), null);
    expect(history.next()).toBeUndefined();
    expect(history.previous()).toEqual(bot("b"));
  });

  it("steps over deleted chats in both directions", () => {
    const gone = new Set<string>();
    const exists = (entry: ChatHistoryEntry) => !gone.has(entry.id);
    const history = createChatHistory(exists);
    history.record(bot("a"), null);
    history.record(bot("gone"), null);
    history.record(bot("c"), null);

    gone.add("gone");
    expect(history.previous()).toEqual(bot("a"));

    history.record(bot("a"), history.nearest(-1));
    expect(history.next()).toEqual(bot("c"));
  });

  it("never returns the chat that is already open", () => {
    const history = createChatHistory(allExist);
    history.record(bot("a"), null);
    history.record(bot("b"), null);
    // Open "a" again through Back, then Forward must not offer "a" while it is open.
    history.record(bot("a"), history.nearest(-1));
    expect(history.next()).toEqual(bot("b"));
    history.record(bot("b"), history.nearest(1));
    expect(history.previous()).toEqual(bot("a"));
    expect(history.next()).toBeUndefined();
  });

  it("caps the history at 50 entries, dropping the oldest", () => {
    const history = createChatHistory(allExist);
    for (let i = 0; i < 55; i++) history.record(bot(`b${i}`), null);
    expect(history.entryAt(0)).toEqual(bot("b5"));
    expect(history.entryAt(49)).toEqual(bot("b54"));
    expect(history.entryAt(50)).toBeUndefined();
    expect(history.nearest(-1)).toBe(48);
  });
});

describe("chatHistoryShortcut", () => {
  const key = (over: Partial<Parameters<typeof chatHistoryShortcut>[0]>) =>
    ({ key: "", metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, target: null, ...over }) as Parameters<typeof chatHistoryShortcut>[0];

  it("maps ⌘[ and ⌘] on macOS", () => {
    expect(chatHistoryShortcut(key({ key: "[", metaKey: true }), true)).toBe("back");
    expect(chatHistoryShortcut(key({ key: "]", metaKey: true }), true)).toBe("forward");
    expect(chatHistoryShortcut(key({ key: "[", ctrlKey: true }), true)).toBeUndefined();
    expect(chatHistoryShortcut(key({ key: "[", metaKey: true, shiftKey: true }), true)).toBeUndefined();
    expect(chatHistoryShortcut(key({ key: "[", metaKey: true, altKey: true }), true)).toBeUndefined();
  });

  it("maps Alt+← and Alt+→ elsewhere, but not inside a field", () => {
    expect(chatHistoryShortcut(key({ key: "ArrowLeft", altKey: true }), false)).toBe("back");
    expect(chatHistoryShortcut(key({ key: "ArrowRight", altKey: true }), false)).toBe("forward");
    expect(chatHistoryShortcut(key({ key: "ArrowLeft" }), false)).toBeUndefined();
    expect(chatHistoryShortcut(key({ key: "ArrowLeft", altKey: true, ctrlKey: true }), false)).toBeUndefined();
    expect(chatHistoryShortcut(key({ key: "ArrowLeft", altKey: true, shiftKey: true }), false)).toBeUndefined();

    const input = document.createElement("input");
    expect(chatHistoryShortcut(key({ key: "ArrowLeft", altKey: true, target: input }), false)).toBeUndefined();
    const area = document.createElement("textarea");
    expect(chatHistoryShortcut(key({ key: "ArrowRight", altKey: true, target: area }), false)).toBeUndefined();
  });
});
