// A deep link to one message inside a channel: "Copy link to message" builds one, and following a link opens the
// thread scrolled to that message. Pure, so the app, the tests and a plain Node script all use the same rules.

/** Where one message lives: its channel, the thread inside it, and the message itself. */
export interface MessagePermalink {
  groupId: string;
  threadId: string;
  messageId: string;
}

const LINK_PATH = "/app";
const GROUP_KEY = "group";
const THREAD_KEY = "thread";
const MESSAGE_KEY = "message";

/**
 * A relative link to a message: `/app#group=<id>&thread=<id>&message=<id>`. Each id is percent-encoded, so one
 * holding `/`, `&`, `#`, `=` or a space comes back out of `parseMessageLink` unchanged.
 */
export function messageLink(permalink: MessagePermalink): string {
  const group = encodeURIComponent(permalink.groupId);
  const thread = encodeURIComponent(permalink.threadId);
  const message = encodeURIComponent(permalink.messageId);
  return `${LINK_PATH}#${GROUP_KEY}=${group}&${THREAD_KEY}=${thread}&${MESSAGE_KEY}=${message}`;
}

/** The part of an address that carries the ids: after its `#`, else its `?`, else the whole thing. */
function fragmentOf(input: string): string {
  const raw = input.trim();
  if (raw.startsWith("#")) return raw.slice(1);
  if (raw.startsWith("?")) return raw.slice(1);
  // A full URL is parsed, not searched for `#`: its own parser knows where the fragment starts.
  let url: URL | null = null;
  try {
    url = new URL(raw);
  } catch {
    url = null;
  }
  if (url) return url.hash ? url.hash.slice(1) : url.search.slice(1);
  const hash = raw.indexOf("#");
  if (hash !== -1) return raw.slice(hash + 1);
  const query = raw.indexOf("?");
  return query === -1 ? raw : raw.slice(query + 1);
}

/**
 * The message a link points at: a full URL (`https://host/app#...`), a bare hash (`#...`), a query string
 * (`group=...` or `?group=...`), or the relative link `messageLink` builds. Null when the input is malformed, when
 * any of the three ids is missing or empty, or when an id's percent encoding is broken (`%` alone).
 */
export function parseMessageLink(input: string): MessagePermalink | null {
  const fragment = fragmentOf(input);
  // `URLSearchParams` decodes permissively: it keeps a lone or truncated `%` as written. This pass rejects it.
  try {
    decodeURIComponent(fragment);
  } catch {
    return null;
  }
  const params = new URLSearchParams(fragment);
  const groupId = params.get(GROUP_KEY) ?? "";
  const threadId = params.get(THREAD_KEY) ?? "";
  const messageId = params.get(MESSAGE_KEY) ?? "";
  if (!groupId || !threadId || !messageId) return null;
  return { groupId, threadId, messageId };
}

/** Whether two links point at the very same message. */
export function sameMessage(a: MessagePermalink, b: MessagePermalink): boolean {
  return a.groupId === b.groupId && a.threadId === b.threadId && a.messageId === b.messageId;
}

const MESSAGE_KEYS = [GROUP_KEY, THREAD_KEY, MESSAGE_KEY];

/**
 * A message link in the address bar, consumed: returns the target and the address with the three keys stripped, so a
 * reload does not reopen it. Null when the address carries no message link. Only the fragment is read, so an unrelated
 * `?query` a page sets for its own use is left alone.
 */
export function takeMessageLink(href: string): { permalink: MessagePermalink; rest: string } | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  const params = new URLSearchParams(url.hash.slice(1));
  if (!MESSAGE_KEYS.some((key) => params.has(key))) return null;
  const permalink = parseMessageLink(url.hash);
  if (!permalink) return null;
  for (const key of MESSAGE_KEYS) params.delete(key);
  const fragment = params.toString();
  url.hash = fragment ? `#${fragment}` : "";
  return { permalink, rest: `${url.pathname}${url.search}${url.hash}` };
}
