import { describe, expect, it } from "vitest";
import { computerAvailabilityFor, connectedComputers } from "./computer-availability";

describe("connectedComputers", () => {
  it("counts an online computer and a known one still lent, online or not", () => {
    const computers = connectedComputers({
      computers: [{ id: "c1", name: "Studio Mac", online: true, busy: false, lastSeenAt: 1, scopes: {} }],
      known: [
        { id: "c1", name: "Studio Mac", platform: "darwin", online: true, busy: false, lent: true, lastSeenAt: 1, lastUsedAt: null, scopes: {} },
        { id: "c2", name: "Office PC", platform: "win32", online: false, busy: false, lent: true, lastSeenAt: 2, lastUsedAt: null, scopes: {} },
        { id: "c3", name: "Old laptop", platform: "linux", online: false, busy: false, lent: false, lastSeenAt: 3, lastUsedAt: null, scopes: {} },
      ],
    });
    expect(computers.map((computer) => computer.id).sort()).toEqual(["c1", "c2"]);
    expect(computers.find((computer) => computer.id === "c2")).toMatchObject({ name: "Office PC", online: false, lent: true });
  });

  it("keeps a computer online in `computers` even when `known` never lists it", () => {
    const computers = connectedComputers({ computers: [{ id: "c9", name: "Tiny", online: true }] });
    expect(computers).toEqual([{ id: "c9", name: "Tiny", online: true, lent: true }]);
  });

  it("answers nothing for a missing, malformed or empty payload", () => {
    for (const body of [undefined, null, "nope", 42, {}, { computers: "x", known: 7 }]) {
      expect(connectedComputers(body)).toEqual([]);
    }
    expect(connectedComputers({ computers: [], known: [] })).toEqual([]);
  });
});

describe("computerAvailabilityFor", () => {
  it("is desktop whatever the server answers", () => {
    expect(computerAvailabilityFor(true, { computers: [], known: [] })).toEqual({ kind: "desktop" });
    expect(computerAvailabilityFor(true, undefined)).toEqual({ kind: "desktop" });
  });

  it("is connected on the web only when a computer is connected", () => {
    const lent = { known: [{ id: "c1", name: "Mac", online: false, lent: true }] };
    expect(computerAvailabilityFor(false, lent)).toMatchObject({ kind: "connected" });
    expect(computerAvailabilityFor(false, { computers: [], known: [] })).toEqual({ kind: "none" });
    expect(computerAvailabilityFor(false, undefined)).toEqual({ kind: "none" });
  });
});
