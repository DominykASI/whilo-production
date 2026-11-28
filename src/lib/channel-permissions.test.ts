import { describe, expect, it } from "vitest";
import {
  CHANNEL_KEYS,
  channelMay,
  channelPermissions,
  isChannelKey,
  newOverride,
  overridesFor,
  type ChannelOverride,
} from "@/lib/channel-permissions";

const base = new Set(["post", "talk_to_agents", "manage_channels"]);
const ov = (target: ChannelOverride["target"], allow: string[], deny: string[], id?: string): ChannelOverride =>
  ({ target, id, allow, deny } as ChannelOverride);

describe("channelPermissions", () => {
  it("leaves permissions alone with no exceptions", () => {
    expect([...channelPermissions(base, [])].sort()).toEqual([...base].sort());
  });

  it("never overrides an administrator", () => {
    const denied = ov("everyone", [], ["post"]);
    expect(channelPermissions(new Set(["administrator", "post"]), [denied]).has("post")).toBe(true);
  });

  it("denies a key for everyone", () => {
    expect(channelMay(base, [ov("everyone", [], ["post"])], "post")).toBe(false);
  });

  it("lets one person's own exception beat everyone's", () => {
    const overrides = [ov("everyone", [], ["post"]), ov("person", ["post"], [], "u1")];
    expect(channelMay(base, overrides, "post")).toBe(true);
  });

  it("lets any role allow win over a role deny", () => {
    const overrides = [ov("role", ["talk_to_agents"], [], "r1"), ov("role", [], ["talk_to_agents"], "r2")];
    expect(channelMay(base, overrides, "talk_to_agents")).toBe(true);
  });

  it("falls back to everyone when no person or role decides", () => {
    const overrides = [ov("everyone", ["post"], ["talk_to_agents"]), ov("role", [], [], "r1")];
    expect(channelMay(base, overrides, "post")).toBe(true);
    expect(channelMay(base, overrides, "talk_to_agents")).toBe(false);
  });

  it("never takes away manage_channels held in the workspace", () => {
    expect(channelMay(base, [ov("everyone", [], ["manage_channels"])], "manage_channels")).toBe(true);
  });

  it("can grant a key the workspace did not give", () => {
    const limited = new Set(["post"]);
    expect(channelMay(limited, [ov("everyone", ["talk_to_agents"], [])], "talk_to_agents")).toBe(true);
  });

  it("keeps a key when nothing decides it", () => {
    expect(channelMay(base, [ov("role", [], [], "r1")], "post")).toBe(true);
  });
});

describe("overridesFor", () => {
  const all = [ov("everyone", [], ["post"]), ov("role", [], [], "r1"), ov("role", [], [], "r2"), ov("person", [], [], "u1"), ov("person", [], [], "u2")];

  it("keeps everyone's, the person's roles' and their own", () => {
    const applied = overridesFor(all, "u1", ["r2"]);
    expect(applied).toHaveLength(3);
    expect(applied.map((o) => o.id ?? o.target)).toEqual(["everyone", "r2", "u1"]);
  });

  it("matches nobody's roles when the person has none", () => {
    expect(overridesFor(all, "u1")).toHaveLength(2);
  });
});

describe("guards", () => {
  it("accepts only channel keys", () => {
    expect(CHANNEL_KEYS.every(isChannelKey)).toBe(true);
    expect(isChannelKey("administrator")).toBe(false);
    expect(isChannelKey(42)).toBe(false);
  });

  it("starts an exception empty", () => {
    expect(newOverride("role", "r1")).toEqual({ target: "role", id: "r1", allow: [], deny: [] });
  });
});