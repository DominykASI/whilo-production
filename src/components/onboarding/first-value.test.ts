import { describe, expect, it } from "vitest";
import { firstValueStage } from "./first-value";

const empty = { messages: [] as { role: string }[] };
const answered = { messages: [{ role: "user" }, { role: "bot" }] };

describe("firstValueStage", () => {
  it("offers the guided task until the pet has answered", () => {
    expect(firstValueStage(empty, { taskDone: false, doneSeen: false })).toBe("task");
    expect(firstValueStage(answered, { taskDone: false, doneSeen: false })).toBe("done");
  });
  it("never returns a stage the person finished", () => {
    expect(firstValueStage(empty, { taskDone: true, doneSeen: false })).toBeNull();
    expect(firstValueStage(answered, { taskDone: false, doneSeen: true })).toBeNull();
    expect(firstValueStage(answered, { taskDone: true, doneSeen: true })).toBeNull();
  });
  it("a dismissed task still earns the share card once the pet answers", () => {
    expect(firstValueStage(answered, { taskDone: true, doneSeen: false })).toBe("done");
  });
});
