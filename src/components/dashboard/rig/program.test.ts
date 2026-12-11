import { lookAt, pinnedEpochMs } from "./program";

const second = 1000;
const minute = 60 * second;

describe("broadcast program", () => {
  it("gives each look its own 3-minute window", () => {
    expect(lookAt(0).id).toBe("red-room");
    expect(lookAt(3 * minute - 1).id).toBe("red-room");
    expect(lookAt(3 * minute).id).toBe("violet-haze");
    expect(lookAt(6 * minute - 1).id).toBe("violet-haze");
    expect(lookAt(6 * minute).id).toBe("split");
    expect(lookAt(9 * minute).id).toBe("cold");
    expect(lookAt(12 * minute - 1).id).toBe("cold");
  });

  it("wraps to the start of the 12-minute cycle", () => {
    expect(lookAt(12 * minute).id).toBe("red-room");
    expect(lookAt(15 * minute).id).toBe("violet-haze");
  });

  it("gives every listener the same look at the same wall-clock time", () => {
    const now = Date.UTC(2026, 11, 10, 22, 4, 30);
    expect(lookAt(now)).toEqual(lookAt(now));
    expect(lookAt(now + 12 * minute)).toEqual(lookAt(now));
    // Days hold a whole number of cycles. 22:04:30 UTC is 1324.5 minutes into
    // the day, so 4.5 minutes into a cycle: Violet haze.
    expect(lookAt(now).id).toBe("violet-haze");
  });
});

describe("pinned program time", () => {
  it("pins program time to ?rig-at seconds outside production", () => {
    expect(pinnedEpochMs("?rig-at=200", "development")).toBe(200 * second);
    expect(lookAt(pinnedEpochMs("?rig-at=200", "development")!).name).toBe(
      "Violet haze",
    );
    expect(pinnedEpochMs("?style=techno&rig-at=0", "test")).toBe(0);
  });

  it("ignores ?rig-at in production builds", () => {
    expect(pinnedEpochMs("?rig-at=200", "production")).toBeNull();
  });

  it("ignores a missing or unreadable ?rig-at", () => {
    expect(pinnedEpochMs("", "development")).toBeNull();
    expect(pinnedEpochMs("?rig-at=", "development")).toBeNull();
    expect(pinnedEpochMs("?rig-at=soon", "development")).toBeNull();
    expect(pinnedEpochMs("?rig-at=-5", "development")).toBeNull();
  });
});
