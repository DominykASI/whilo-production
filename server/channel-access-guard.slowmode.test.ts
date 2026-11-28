import { describe, expect, it } from "vitest";
import { slowmodeRefusal } from "./channel-access-guard.ts";
import type { MemberAuthority } from "./channel-authority.ts";
import type { GroupRecord } from "./store.ts";

const board = (slowmodeSeconds?: number) => ({ slowmodeSeconds }) as unknown as GroupRecord;
const member = (memberKey: string, ownerOrAdmin = false): MemberAuthority =>
  ({ memberKey, ownerOrAdmin }) as MemberAuthority;

describe("slowmodeRefusal", () => {
  const now = 1_000_000;
  const rows = [
    { sender: { id: "ana@team.test" }, createdAt: now - 10_000 },
    { sender: { id: "beto@team.test" }, createdAt: now - 1_000 },
  ];

  it("lets a send through when the channel has no slow mode", () => {
    expect(slowmodeRefusal(board(undefined), member("ana@team.test"), rows, now)).toBeNull();
    expect(slowmodeRefusal(board(0), member("ana@team.test"), rows, now)).toBeNull();
  });

  it("lets a send through for someone who has not posted in the window", () => {
    expect(slowmodeRefusal(board(60), member("caio@team.test"), rows, now)).toBeNull();
  });

  it("holds a person who posted inside the window, reporting the wait", () => {
    const refusal = slowmodeRefusal(board(60), member("ana@team.test"), rows, now);
    expect(refusal).not.toBeNull();
    expect(refusal!.retryAfterSeconds).toBe(50);
    expect(refusal!.error).toContain("slow mode");
    expect(refusal!.error).toContain("50s");
  });

  it("lets the same person through once their window has passed", () => {
    expect(slowmodeRefusal(board(60), member("ana@team.test"), rows, now + 60_000)).toBeNull();
  });

  it("never holds whoever may manage the channel", () => {
    expect(slowmodeRefusal(board(600), member("ana@team.test", true), rows, now)).toBeNull();
  });

  it("measures the clock from that person's own line, not a neighbor's", () => {
    // Beto posted a second ago, but Ana's own line is 10s old and the window is 5s: Ana is free.
    expect(slowmodeRefusal(board(5), member("ana@team.test"), rows, now)).toBeNull();
  });

  it("reads a long wait in minutes", () => {
    const refusal = slowmodeRefusal(board(600), member("ana@team.test"), rows, now);
    expect(refusal!.error).toContain("10m");
  });
});