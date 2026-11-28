// The rules that decide who counts as here, and who a channel is allowed to look at.

import { describe, expect, it } from "vitest";

import { PRESENCE_TTL_MS, PresenceDirectory, presentAmong, presentMembers } from "./presence-directory";

const NOW = 1_800_000_000_000;

describe("presentMembers", () => {
  it("keeps an arrival inside the window", () => {
    expect(presentMembers([{ key: "ana", at: NOW - 1_000 }], NOW)).toEqual([{ key: "ana", at: NOW - 1_000 }]);
  });

  it("drops an arrival older than the window", () => {
    expect(presentMembers([{ key: "ana", at: NOW - PRESENCE_TTL_MS - 1 }], NOW)).toEqual([]);
  });

  it("counts an arrival exactly on the edge, so one missed ping is not an absence", () => {
    expect(presentMembers([{ key: "ana", at: NOW - PRESENCE_TTL_MS }], NOW)).toEqual([{ key: "ana", at: NOW - PRESENCE_TTL_MS }]);
  });

  it("keeps one row per member, the newest", () => {
    const rows = presentMembers(
      [
        { key: "ana", at: NOW - 30_000 },
        { key: "ana", at: NOW - 1_000 },
      ],
      NOW,
    );
    expect(rows).toEqual([{ key: "ana", at: NOW - 1_000 }]);
  });

  it("puts the newest first", () => {
    const rows = presentMembers(
      [
        { key: "ana", at: NOW - 50_000 },
        { key: "bruno", at: NOW - 1_000 },
        { key: "caio", at: NOW - 20_000 },
      ],
      NOW,
    );
    expect(rows.map((row) => row.key)).toEqual(["bruno", "caio", "ana"]);
  });

  it("breaks a tie by name so the answer is stable", () => {
    const rows = presentMembers(
      [
        { key: "caio", at: NOW - 1_000 },
        { key: "ana", at: NOW - 1_000 },
      ],
      NOW,
    );
    expect(rows.map((row) => row.key)).toEqual(["ana", "caio"]);
  });

  it("answers an empty directory with nothing", () => {
    expect(presentMembers([], NOW)).toEqual([]);
  });
});

describe("PresenceDirectory", () => {
  it("remembers who arrived", () => {
    const directory = new PresenceDirectory();
    directory.arrive("ana", NOW);
    expect(directory.present(NOW).map((row) => row.key)).toEqual(["ana"]);
  });

  it("says a first arrival changed something", () => {
    expect(new PresenceDirectory().arrive("ana", NOW)).toBe(true);
  });

  it("says a repeat at the same instant changed nothing, so no broadcast is sent", () => {
    const directory = new PresenceDirectory();
    directory.arrive("ana", NOW);
    expect(directory.arrive("ana", NOW)).toBe(false);
  });

  it("says a later arrival changed something", () => {
    const directory = new PresenceDirectory();
    directory.arrive("ana", NOW);
    expect(directory.arrive("ana", NOW + 1)).toBe(true);
  });

  it("forgets a member who expired as soon as anyone else arrives", () => {
    const directory = new PresenceDirectory();
    directory.arrive("ana", NOW);
    directory.arrive("bruno", NOW + PRESENCE_TTL_MS + 1);
    expect(directory.present(NOW + PRESENCE_TTL_MS + 1).map((row) => row.key)).toEqual(["bruno"]);
  });

  it("does not list an expired member even when nobody new arrives", () => {
    const directory = new PresenceDirectory();
    directory.arrive("ana", NOW);
    expect(directory.present(NOW + PRESENCE_TTL_MS + 1)).toEqual([]);
  });

  it("forgets a member on request, so presence does not outlive membership", () => {
    const directory = new PresenceDirectory();
    directory.arrive("ana", NOW);
    directory.forget("ana");
    expect(directory.present(NOW)).toEqual([]);
  });
});

describe("presentAmong", () => {
  it("keeps only the members the channel may look at", () => {
    const directory = presentMembers(
      [
        { key: "ana", at: NOW - 1_000 },
        { key: "stranger", at: NOW - 2_000 },
      ],
      NOW,
    );
    expect(presentAmong(directory, ["ana", "bruno"])).toEqual(["ana"]);
  });

  it("never reveals someone outside the channel, even as a count", () => {
    expect(presentAmong(presentMembers([{ key: "stranger", at: NOW }], NOW), ["ana"])).toEqual([]);
  });

  it("keeps the newest-first order of the directory", () => {
    const directory = presentMembers(
      [
        { key: "bruno", at: NOW - 5_000 },
        { key: "ana", at: NOW - 1_000 },
      ],
      NOW,
    );
    expect(presentAmong(directory, ["ana", "bruno"])).toEqual(["ana", "bruno"]);
  });

  it("answers a channel nobody is in with nothing", () => {
    expect(presentAmong(presentMembers([{ key: "ana", at: NOW }], NOW), [])).toEqual([]);
  });
});