import type { Page } from "playwright";

import type { Shot } from "../../plan";

async function waitForAnimations(page: Page) {
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((animation) => animation.finished)),
  );
}

async function seedRefreshAndSources(page: Page) {
  const sourcesApi = new URL("/api/admin/source-targets", page.url()).toString();
  const runsApi = new URL("/api/admin/refresh-runs", page.url()).toString();
  const existing = (await (
    await page.request.get(`${sourcesApi}?city=chicago`)
  ).json()) as { owners: unknown[] };

  if (existing.owners.length === 0) {
    const created = await page.request.post(sourcesApi, {
      data: {
        entity: "sourceOwner",
        input: {
          cityId: "city_chicago",
          name: "Fixture Warehouse",
          slug: "fixture-warehouse",
          kind: "venue",
          notes: "",
        },
      },
    });
    const { owner } = (await created.json()) as { owner: { id: string } };
    const target = (
      url: string,
      parserStrategy: string,
      overrides: Record<string, unknown> = {},
    ) =>
      page.request.post(sourcesApi, {
        data: {
          entity: "sourceTarget",
          input: {
            cityId: "city_chicago",
            ownerId: owner.id,
            url,
            sourceType: "official-venue-calendar",
            parserStrategy,
            trustLevel: "primary",
            enabled: true,
            confidenceAdjustment: 0,
            healthStatus: "healthy",
            refreshCadence: "daily",
            notes: "",
            ...overrides,
          },
        },
      });
    await target("https://fixtures.test/warehouse-calendar", "dev-static");
    await target("https://calendar.invalid/chicago.ics", "venue-calendar", {
      trustLevel: "supporting",
      refreshCadence: "manual",
    });
    await page.request.post(`${runsApi}?city=chicago`);
  }

  await page.reload();
}

export const shots: readonly Shot[] = [
  {
    name: "catalog-top",
    title: "Catalog, top of page",
    path: "/admin",
    capture: async (page) => {
      await page.getByRole("heading", { name: "Venues", exact: true }).waitFor();
      await waitForAnimations(page);
      return undefined;
    },
  },
  {
    name: "review-runs-and-lanes",
    title: "Review Queue, runs and Reject expired",
    path: "/admin/review",
    capture: async (page) => {
      await page.route("**/api/admin/refresh-runs**", async (route) => {
        const response = await route.fetch();
        const json = (await response.json()) as {
          runs: unknown[];
          logsByRun: Record<string, unknown>;
          outcomesByRun: Record<string, unknown>;
          reviewItems: Record<string, unknown>[];
        };
        const pastItem = {
          id: "review_item_shot_past",
          runId: "shot_run",
          lane: "new-event",
          status: "pending",
          priority: 80,
          confidence: 85,
          normalizedDraft: {
            title: "Past Warehouse Session",
            startsAt: "2025-05-01T03:00:00.000Z",
          },
          evidence: {
            sourceUrls: ["https://fixtures.test/past-session"],
            excerpts: [],
            contentHashes: [],
          },
        };
        await route.fulfill({
          status: response.status(),
          headers: response.headers(),
          contentType: "application/json",
          body: JSON.stringify({
            ...json,
            reviewItems: [pastItem, ...(json.reviewItems ?? [])],
          }),
        });
      });
      await seedRefreshAndSources(page);
      await page.getByRole("button", { name: /Reject expired \(1\)/i }).waitFor();
      await waitForAnimations(page);
      return page.getByRole("main");
    },
  },
  {
    name: "sources-top",
    title: "Sources, top of page",
    path: "/admin/sources",
    capture: async (page) => {
      await seedRefreshAndSources(page);
      await page
        .getByRole("region", { name: /Fixture Warehouse source owner/i })
        .waitFor();
      await waitForAnimations(page);
      return undefined;
    },
  },
  {
    name: "admin-locked",
    title: "Admin locked form",
    path: "/admin",
    capture: async (page) => {
      await page.route("**/api/admin/**", (route) =>
        route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({ error: "Admin secret required" }),
        }),
      );
      await page.reload();
      await page.getByRole("heading", { name: "Admin locked" }).waitFor();
      await waitForAnimations(page);
      return undefined;
    },
  },
];
