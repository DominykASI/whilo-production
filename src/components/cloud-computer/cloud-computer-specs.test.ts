import { describe, expect, it } from "vitest";

import { cloudComputerSpec } from "./cloud-computer-specs";

describe("cloudComputerSpec", () => {
  it("sizes a Boat cloud desktop by plan tier", () => {
    expect(cloudComputerSpec("box", "starter")).toEqual({ cpus: 2, memoryGb: 4, storageGb: 51 });
    expect(cloudComputerSpec("box", "personal")).toEqual({ cpus: 4, memoryGb: 8, storageGb: 51 });
    expect(cloudComputerSpec("box", "pro")).toEqual({ cpus: 8, memoryGb: 16, storageGb: 111 });
    expect(cloudComputerSpec("box", "max")).toEqual({ cpus: 16, memoryGb: 32, storageGb: 251 });
    expect(cloudComputerSpec("box", "team")).toEqual({ cpus: 16, memoryGb: 32, storageGb: 251 });
  });

  it("sizes a Daytona cloud desktop by plan tier", () => {
    expect(cloudComputerSpec("daytona", "starter")).toEqual({ cpus: 1, memoryGb: 1, storageGb: 3 });
    expect(cloudComputerSpec("daytona", "personal")).toEqual({ cpus: 2, memoryGb: 4, storageGb: 8 });
    expect(cloudComputerSpec("daytona", "pro")).toEqual({ cpus: 4, memoryGb: 8, storageGb: 10 });
    expect(cloudComputerSpec("daytona", "max")).toEqual({ cpus: 4, memoryGb: 8, storageGb: 10 });
  });

  it("falls back to each provider's default for an unnamed or unknown tier", () => {
    expect(cloudComputerSpec("box", null)).toEqual({ cpus: 4, memoryGb: 8, storageGb: 51 });
    expect(cloudComputerSpec("box", "enterprise")).toEqual({ cpus: 4, memoryGb: 8, storageGb: 51 });
    expect(cloudComputerSpec("daytona", undefined)).toEqual({ cpus: 1, memoryGb: 1, storageGb: 3 });
    expect(cloudComputerSpec(undefined, "pro")).toEqual({ cpus: 8, memoryGb: 16, storageGb: 111 });
  });

  it("has no plan size for the person's own VPS", () => {
    expect(cloudComputerSpec("vps", "pro")).toBeNull();
  });
});
