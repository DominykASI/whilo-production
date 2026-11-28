// The directory answers "who is in this channel", and the only hard rule is that it never names someone the channel
// may not look at — not even as a count.

import { describe, expect, it, vi } from "vitest";

import type { RequestAuth } from "../request-auth.ts";
import { createPresenceDirectoryRoutes } from "./presence-directory.ts";

const OWNER: RequestAuth = { kind: "loopback", scopes: ["admin", "client"] };
const NOW = 1_800_000_000_000;

function call(
  groupId: string,
  options: { audience?: string[] | null; known?: boolean; present?: Array<{ key: string; at: number }>; method?: string } = {},
) {
  const answers: Array<[number, unknown]> = [];
  const audience = vi.fn(() => (options.audience === undefined ? ["ana", "bruno"] : options.audience));
  const route = createPresenceDirectoryRoutes({
    present: () => options.present ?? [{ key: "ana", at: NOW - 1_000 }, { key: "bruno", at: NOW - 2_000 }],
    audience,
    known: () => options.known ?? true,
  });
  const path = `/api/presence/channel/${encodeURIComponent(groupId)}`;
  const done = route({
    req: {} as never,
    res: {} as never,
    url: new URL(`http://x${path}`),
    path,
    method: options.method ?? "GET",
    auth: OWNER,
    json: ((_res: unknown, status: number, value: unknown) => { answers.push([status, value]); }) as never,
    readBody: (async () => undefined) as never,
  });
  return { done, answers, audience };
}

describe("GET /api/presence/channel/:groupId", () => {
  it("lists the people in the channel who are here", async () => {
    const { done, answers } = call("dev");
    await done;
    expect(answers).toEqual([[200, { present: ["ana", "bruno"] }]]);
  });

  it("answers with an empty list when nobody is here", async () => {
    const { done, answers } = call("dev", { present: [] });
    await done;
    expect(answers).toEqual([[200, { present: [] }]]);
  });

  it("never names someone the channel may not look at", async () => {
    const { done, answers } = call("dev", {
      audience: ["ana"],
      present: [{ key: "ana", at: NOW - 1_000 }, { key: "stranger", at: NOW - 500 }],
    });
    await done;
    expect(answers).toEqual([[200, { present: ["ana"] }]]);
  });

  it("refuses a caller who may not look at this channel at all", async () => {
    const { done, answers } = call("dev", { audience: null });
    await done;
    expect(answers).toEqual([[403, { error: "this channel is not yours to see" }]]);
  });

  it("tells an unknown channel apart from an empty one", async () => {
    const { done, answers } = call("ghost", { known: false });
    await done;
    expect(answers).toEqual([[404, { error: "no such channel" }]]);
  });

  it("rejects a channel id it cannot read rather than guessing", async () => {
    const { done, answers } = call("bad id with spaces");
    await done;
    expect(answers).toEqual([[400, { error: "that is not a channel id" }]]);
  });

  it("asks the channel who it may look at, keyed by the caller", async () => {
    const { done, audience } = call("dev");
    await done;
    expect(audience).toHaveBeenCalledWith(OWNER, "dev");
  });

  it("passes every other method through", async () => {
    const { done, answers } = call("dev", { method: "POST" });
    expect(await done).not.toBe(undefined);
    expect(answers).toEqual([]);
  });

  it("passes a different path through", async () => {
    const answers: Array<[number, unknown]> = [];
    const route = createPresenceDirectoryRoutes({ present: () => [], audience: () => [], known: () => true });
    const out = await route({
      req: {} as never, res: {} as never, url: new URL("http://x/api/presence/active"),
      path: "/api/presence/active", method: "POST", auth: OWNER,
      json: ((_r: unknown, s: number, v: unknown) => { answers.push([s, v]); }) as never,
      readBody: (async () => undefined) as never,
    });
    expect(out).not.toBe(undefined);
    expect(answers).toEqual([]);
  });
});