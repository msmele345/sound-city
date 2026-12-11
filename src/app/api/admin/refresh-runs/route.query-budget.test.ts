import { NextRequest } from "next/server";

import type { RefreshStore } from "@/server/refresh/refresh-store";
import { createSeedRefreshStore } from "@/server/refresh/store";

import { GET } from "./route";

let currentStore: RefreshStore;

vi.mock("@/server/refresh/refresh-store", () => ({
  getRefreshStore: () => currentStore,
}));

const cityId = "city_chicago";

async function storeWithRuns(runCount: number) {
  const store = createSeedRefreshStore();
  for (let index = 0; index < runCount; index += 1) {
    const run = await store.createRefreshRun({
      cityId,
      trigger: "manual",
      triggeredBy: "query-budget-test",
    });
    await store.createRunLog({
      runId: run.id,
      sourceTargetId: null,
      level: "info",
      message: `Run ${index}`,
      metadata: null,
    });
    await store.createRefreshTargetOutcome({
      runId: run.id,
      sourceTargetId: `target_${index}`,
      startedAt: "2026-12-01T12:00:00.000Z",
    });
  }
  return store;
}

function countingReads(store: RefreshStore) {
  const reads: string[] = [];
  const counted = new Proxy(store, {
    get(target, property, receiver) {
      const value = Reflect.get(target, property, receiver);
      if (
        typeof value === "function" &&
        typeof property === "string" &&
        /^(list|get)/.test(property)
      ) {
        return (...args: unknown[]) => {
          reads.push(property);
          return value.apply(target, args);
        };
      }
      return value;
    },
  });
  return { counted, reads };
}

async function readsForRunHistory(runCount: number) {
  const { counted, reads } = countingReads(await storeWithRuns(runCount));
  currentStore = counted;

  const response = await GET(
    new NextRequest(new URL("/api/admin/refresh-runs", "http://localhost:3000")),
  );
  const body = await response.json();

  expect(response.status).toBe(200);
  expect(body.runs).toHaveLength(runCount);
  return reads;
}

describe("admin refresh-runs GET query budget", () => {
  const originalAdminSecret = process.env.ADMIN_SECRET;

  beforeEach(() => {
    delete process.env.ADMIN_SECRET;
  });

  afterEach(() => {
    if (originalAdminSecret) {
      process.env.ADMIN_SECRET = originalAdminSecret;
    }
  });

  it("reads the store the same number of times for 1 run as for 150", async () => {
    const oneRun = await readsForRunHistory(1);
    const manyRuns = await readsForRunHistory(150);

    expect(manyRuns).toEqual(oneRun);
  });
});
