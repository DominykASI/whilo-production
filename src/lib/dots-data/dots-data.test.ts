import { afterEach, describe, expect, it, vi } from "vitest";

import { DotsDataError, fetchAgentRoster, fetchNeedsYou, fetchProviderInstances, fetchRoutines, fetchSkillsLibrary, fetchThreadMessages, fetchUsageSummary } from "./index";
import { assignBotSkills } from "./library";
import { toDotsDataError } from "./errors";
import { ApiError } from "@/state/api";

function stubFetch(handler: (path: string, init?: RequestInit) => Response | Promise<Response>) {
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = typeof input === "string" ? input : input instanceof URL ? input.pathname + input.search : input.url;
    return handler(path, init);
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("dots-data requests", () => {
  it("fetchAgentRoster reads /api/bots?messages=0 and keeps bots and groups", async () => {
    const fetch = stubFetch(() => json({ bots: [{ id: "b1", name: "Ada" }], groups: [{ id: "g1", name: "Room" }] }));
    const roster = await fetchAgentRoster();
    expect(fetch.mock.calls.some(([path]) => String(path).includes("/api/bots?messages=0"))).toBe(true);
    expect(roster.bots).toHaveLength(1);
    expect(roster.groups).toHaveLength(1);
  });

  it("fetchAgentRoster rejects a body without the roster arrays", async () => {
    stubFetch(() => json({ bots: "nope" }));
    await expect(fetchAgentRoster()).rejects.toMatchObject({ name: "DotsDataError", kind: "invalid" });
  });

  it("fetchThreadMessages sends limit/before/around and validates the page", async () => {
    const fetch = stubFetch(() => json({ messages: [{ id: "m1" }], hasMore: true, activeLeafId: "m1" }));
    const page = await fetchThreadMessages("t/1", { limit: 30, before: "m9" });
    const call = fetch.mock.calls.find(([path]) => String(path).includes("/api/threads/"));
    expect(decodeURIComponent(String(call?.[0]))).toContain("/api/threads/t/1/messages?limit=30&before=m9");
    expect(page.messages).toHaveLength(1);
    expect(page.hasMore).toBe(true);
    expect(page.activeLeafId).toBe("m1");
  });

  it("fetchUsageSummary passes the range and grouping through", async () => {
    const fetch = stubFetch(() => json({
      from: "2026-11-01T00:00:00.000Z", to: "2026-11-04T00:00:00.000Z", groupBy: "day",
      groups: [], total: { key: "total", label: "Total", turns: 0, input: 0, output: 0, cachedInput: 0, costUsd: null, estimatedUsd: null, unpriced: 0, billableUsd: null },
      budget: null, billing: null,
    }));
    const summary = await fetchUsageSummary({ from: "2026-11-01", to: "2026-11-04" }, "day");
    const call = fetch.mock.calls.find(([path]) => String(path).includes("/api/usage?"));
    expect(String(call?.[0])).toContain("groupBy=day");
    expect(String(call?.[0])).toContain("from=2026-11-01");
    expect(summary.groupBy).toBe("day");
  });

  it("fetchRoutines scopes by since and rejects partial answers", async () => {
    stubFetch(() => json({ routines: [{ id: "r1" }], runs: [{ id: "run1" }] }));
    const answer = await fetchRoutines({ since: 123 });
    expect(answer.routines).toHaveLength(1);
    stubFetch(() => json({ routines: [] }));
    await expect(fetchRoutines()).rejects.toBeInstanceOf(DotsDataError);
  });

  it("fetchProviderInstances and fetchSkillsLibrary read their lists", async () => {
    stubFetch((path) => {
      if (path.includes("/api/instances")) return json({ instances: [{ instanceId: "claude", driverKind: "claude" }] });
      if (path.includes("/api/skills-library")) return json({ skills: [{ name: "greet" }] });
      return json({}, 404);
    });
    await expect(fetchProviderInstances()).resolves.toHaveLength(1);
    await expect(fetchSkillsLibrary()).resolves.toHaveLength(1);
  });

  it("assignBotSkills PUTs the whole list to the bot's skills-library", async () => {
    const fetch = stubFetch(() => json({ assignedSkills: ["a", "b"] }));
    const answer = await assignBotSkills("bot 1", ["a", "b"]);
    const call = fetch.mock.calls.find(([path, init]) => String(path).includes("/api/bots/") && init?.method === "PUT");
    expect(decodeURIComponent(String(call?.[0]))).toBe("/api/bots/bot 1/skills-library");
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ skills: ["a", "b"] });
    expect(answer.assignedSkills).toEqual(["a", "b"]);
  });

  it("fetchNeedsYou unwraps items", async () => {
    stubFetch(() => json({ items: [{ kind: "question", id: "q1" }] }));
    await expect(fetchNeedsYou()).resolves.toHaveLength(1);
  });
});

describe("DotsDataError mapping", () => {
  it("maps ApiError statuses to kinds", () => {
    expect(toDotsDataError(new ApiError("no", 401)).kind).toBe("unauthorized");
    expect(toDotsDataError(new ApiError("no", 403)).kind).toBe("forbidden");
    expect(toDotsDataError(new ApiError("no", 404)).kind).toBe("not-found");
    expect(toDotsDataError(new ApiError("no", 409)).kind).toBe("refused");
    expect(toDotsDataError(new ApiError("no", 400)).kind).toBe("invalid");
    expect(toDotsDataError(new ApiError("asleep", 503)).kind).toBe("unavailable");
    expect(toDotsDataError(new ApiError("boom", 500)).kind).toBe("server");
  });

  it("maps network failures and passes DotsDataError through", () => {
    expect(toDotsDataError(new TypeError("Failed to fetch")).kind).toBe("network");
    const own = new DotsDataError("invalid", "bad");
    expect(toDotsDataError(own)).toBe(own);
    expect(toDotsDataError("weird").kind).toBe("server");
  });

  it("surfaces server error bodies as DotsDataError, not ApiError", async () => {
    stubFetch(() => json({ error: "no such bot" }, 404));
    const failure = await fetchAgentRoster().catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(DotsDataError);
    expect((failure as DotsDataError).kind).toBe("not-found");
    expect((failure as DotsDataError).message).toBe("no such bot");
  });
});
