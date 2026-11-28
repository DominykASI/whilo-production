import { describe, expect, it } from "vitest";
import { archiveRefusal } from "./channel-access-guard.ts";
import type { GroupRecord } from "./store.ts";

const board = (archivedAt?: number | null) => ({ archivedAt }) as unknown as GroupRecord;

describe("archiveRefusal", () => {
  it("lets a send through when the channel is live", () => {
    expect(archiveRefusal(board(undefined))).toBeNull();
    expect(archiveRefusal(board(null))).toBeNull();
  });

  it("refuses a send while the channel carries an archive timestamp", () => {
    const refusal = archiveRefusal(board(1_000_000));
    expect(refusal).not.toBeNull();
    expect(refusal!.status).toBe(403);
    expect(refusal!.error).toContain("archived");
  });
});
