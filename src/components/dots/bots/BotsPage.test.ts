import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { initialState, StoreContext, type AppState, type Bot, type InstanceInfo } from "@/state/store";
import { BotsPage } from "./BotsPage";

const scout: Bot = {
  id: "scout",
  threadId: "scout-main",
  name: "Scout",
  title: "Research",
  description: "Checks every claim against a source",
  notifications: true,
  color: "green",
  unread: false,
  modelSelection: { instanceId: "fake", model: "mock-1" },
  messages: [],
  tasks: [{ threadId: "scout-main", title: "Main", createdAt: 10 }],
};

const hidden: Bot = { ...scout, id: "hidden-bot", name: "Hidden", hidden: true };

const instance = {
  instanceId: "fake",
  driverKind: "fake",
  displayName: "Fake engine",
  snapshot: { state: "available" },
  models: { default: "mock-1", options: [{ id: "mock-1", label: "Mock 1" }] },
} as InstanceInfo;

function render(state: Partial<AppState>) {
  const value = {
    state: { ...initialState, hydrated: true, bots: [scout], instances: [instance], pendingQueued: {}, routines: [], ...state },
    dispatch: vi.fn(),
    flushBotPatches: vi.fn(),
    refreshInstances: vi.fn(),
    refreshModels: vi.fn(),
  };
  return renderToStaticMarkup(createElement(StoreContext.Provider, { value: value as never }, createElement(BotsPage)));
}

describe("BotsPage", () => {
  it("lists each visible bot with its status, model and preview", () => {
    const html = render({});
    expect(html).toContain("Agents");
    expect(html).toContain("Scout");
    expect(html).toContain("Research");
    expect(html).toContain("Idle");
    expect(html).toContain("Mock 1");
    expect(html).toContain("Checks every claim against a source");
  });

  it("hides archived bots and offers the create flow when the roster is empty", () => {
    const html = render({ bots: [hidden] });
    expect(html).not.toContain("Hidden");
    expect(html).toContain("No agents yet");
    expect(html).toContain("Create an agent");
  });

  it("marks a bot that waits on the person", () => {
    const html = render({ bots: [{ ...scout, activity: "waiting-on-you" }] });
    expect(html).toContain("Needs you");
  });
});
