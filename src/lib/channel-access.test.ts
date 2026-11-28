import { describe, expect, it } from "vitest";
import { accessInput, accessOf, accessValid, joinable } from "@/lib/channel-access";

describe("accessOf", () => {
  it("reads a public channel", () => {
    expect(accessOf({ accessMode: "public" }).mode).toBe("public");
  });
  it("reads a private channel with no roles as private", () => {
    expect(accessOf({ accessMode: "private" }).mode).toBe("private");
  });
  it("reads a roles channel as roles", () => {
    expect(accessOf({ accessMode: "roles", audienceRoleIds: ["r1"] })).toEqual({ mode: "roles", roleIds: ["r1"] });
  });
  it("carries the roles it is limited to", () => {
    expect(accessOf({ accessMode: "roles", audienceRoleIds: ["a", "b"] }).roleIds).toEqual(["a", "b"]);
  });
});

describe("accessValid", () => {
  it("needs a role when limited to roles", () => {
    expect(accessValid({ mode: "roles", roleIds: [] })).toBe(false);
    expect(accessValid({ mode: "roles", roleIds: ["r1"] })).toBe(true);
  });
  it("accepts public and private as is", () => {
    expect(accessValid({ mode: "public", roleIds: [] })).toBe(true);
    expect(accessValid({ mode: "private", roleIds: [] })).toBe(true);
  });
});

describe("accessInput", () => {
  it("drops roles for a public channel", () => {
    expect(accessInput({ mode: "public", roleIds: ["r1"] })).toEqual({ accessMode: "public" });
  });
  it("keeps roles for a roles channel", () => {
    expect(accessInput({ mode: "roles", roleIds: ["r1"] })).toEqual({ accessMode: "roles", audienceRoleIds: ["r1"] });
  });
  it("sends no roles for a private channel", () => {
    expect(accessInput({ mode: "private", roleIds: ["r1"] })).toEqual({ accessMode: "private", audienceRoleIds: [] });
  });
});

describe("joinable", () => {
  it("lets anyone join a public channel they are not in", () => {
    expect(joinable({ accessMode: "public", isMember: false })).toBe(true);
  });
  it("refuses a member", () => {
    expect(joinable({ accessMode: "public", isMember: true })).toBe(false);
  });
  it("lets an administrator join anything they see", () => {
    expect(joinable({ accessMode: "private", isMember: false, seenAsAdmin: true })).toBe(true);
  });
  it("refuses a plain private channel", () => {
    expect(joinable({ accessMode: "private", isMember: false })).toBe(false);
  });
});