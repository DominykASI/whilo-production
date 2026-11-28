import { describe, expect, it, vi } from "vitest";
import { userMessageMenu } from "@/components/message-menu";

describe("userMessageMenu task action", () => {
  it("offers to start a task when the channel can keep tasks", () => {
    const onStart = vi.fn();
    const menu = userMessageMenu({ messageId: "m1", task: { onStart } });
    const item = menu.find((entry) => entry.key === "start-task");
    expect(item).toBeTruthy();
    item?.onSelect?.();
    expect(onStart).toHaveBeenCalledOnce();
  });

  it("omits the task action when none is offered", () => {
    const menu = userMessageMenu({ messageId: "m1" });
    expect(menu.find((entry) => entry.key === "start-task")).toBeUndefined();
  });

  it("marks the task action idle-only so it cannot run mid-turn", () => {
    const menu = userMessageMenu({ messageId: "m1", task: { onStart: () => {} } });
    expect(menu.find((entry) => entry.key === "start-task")?.idleOnly).toBe(true);
  });
});