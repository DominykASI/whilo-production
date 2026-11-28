import { describe, expect, it } from "vitest";

import { presenceOf, PRESENCE_REFRESH_MS } from "./channel-presence";

describe("presenceOf", () => {
  it("shows a person the server named as online", () => {
    expect(presenceOf(new Set(["ada@acme.test"]), "ada@acme.test", false)).toBe("online");
  });

  it("shows a person the server did not name as offline", () => {
    expect(presenceOf(new Set(["ada@acme.test"]), "bob@acme.test", false)).toBe("offline");
  });

  it("keeps an outside guest offline even when the directory names their key", () => {
    expect(presenceOf(new Set(["guest@elsewhere.test"]), "guest@elsewhere.test", true)).toBe("offline");
  });

  it("falls back to everyone online when there is no answer yet", () => {
    expect(presenceOf(null, "ada@acme.test", false)).toBe("online");
    expect(presenceOf(null, "ada@acme.test", true)).toBe("offline");
  });

  it("refreshes faster than a member's presence expires, so a dot clears without a full TTL wait", () => {
    expect(PRESENCE_REFRESH_MS).toBeLessThan(120_000);
    expect(PRESENCE_REFRESH_MS).toBeGreaterThan(0);
  });
});