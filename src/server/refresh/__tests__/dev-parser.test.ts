import { describe, expect, it } from "vitest";

import { parseDevStaticTarget } from "../dev-parser";
import type { SourceTargetRecord } from "../types";

const target: SourceTargetRecord = {
  id: "target_fixture",
  ownerId: "owner_fixture",
  cityId: "city_chicago",
  url: "https://fixtures.sound-city.test/dev-static",
  sourceType: "other",
  parserStrategy: "dev-static",
  trustLevel: "experimental",
  enabled: true,
  confidenceAdjustment: 0,
  healthStatus: "healthy",
  failureCount: 0,
  rejectionCount: 0,
  duplicateCount: 0,
  refreshCadence: "manual",
  etag: null,
  lastModified: null,
  lastFetchedAt: null,
  lastSuccessfulRunAt: null,
  lastFailureAt: null,
  lastFailureReason: null,
  notes: "",
  createdAt: "2026-06-01T00:00:00.000Z",
  updatedAt: "2026-06-01T00:00:00.000Z",
};

describe("parseDevStaticTarget", () => {
  it("satisfies the parser identity contract", () => {
    const candidates = parseDevStaticTarget(
      target,
      "run_1",
      "2026-06-13T00:00:00.000Z",
    );

    expect(candidates[0].sourceEventKey).toBe("fixture-new-late-shift");
    expect(candidates[0].materialContentHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("emits stable upcoming event fixtures across days and a past stale-task", () => {
    const first = parseDevStaticTarget(
      target,
      "run_1",
      "2026-12-02T10:00:00.000Z",
    );
    const nextDay = parseDevStaticTarget(
      target,
      "run_2",
      "2026-12-03T23:45:00.000Z",
    );

    expect(first.map((c) => c.materialContentHash)).toEqual(
      nextDay.map((c) => c.materialContentHash),
    );
    const fetchMs = Date.parse("2026-12-03T23:45:00.000Z");
    const nonStale = first.filter((c) => c.lane !== "stale-task");
    const stale = first.find((c) => c.lane === "stale-task");
    expect(
      nonStale.every(
        (c) => Date.parse(String(c.normalizedDraft.startsAt)) > fetchMs,
      ),
    ).toBe(true);
    expect(Date.parse(String(stale?.normalizedDraft.startsAt))).toBeLessThan(
      fetchMs,
    );
  });
});
