import type { Page } from "playwright";

import type { Shot } from "../../plan";

async function waitForAnimations(page: Page) {
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((animation) => animation.finished)),
  );
}

async function seedDirectory(page: Page) {
  const sourcesApi = new URL("/api/admin/source-targets", page.url()).toString();
  const runsApi = new URL("/api/admin/refresh-runs", page.url()).toString();
  const existing = (await (
    await page.request.get(`${sourcesApi}?city=chicago`)
  ).json()) as { owners: unknown[] };

  if (existing.owners.length === 0) {
    const warehouseRes = await page.request.post(sourcesApi, {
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
    const { owner: warehouse } = (await warehouseRes.json()) as {
      owner: { id: string };
    };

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
            ownerId: warehouse.id,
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
      refreshCadence: "weekly",
    });
    await target("https://ra.co/clubs/smartbar/events", "resident-advisor", {
      sourceType: "resident-advisor",
      trustLevel: "experimental",
      enabled: false,
      refreshCadence: "manual",
    });

    // Run one refresh so calendar.invalid gets 1 consecutive source failure warning.
    await page.request.post(`${runsApi}?city=chicago`);

    await page.request.post(sourcesApi, {
      data: {
        entity: "sourceOwner",
        input: {
          cityId: "city_chicago",
          name: "Resident Advisor",
          slug: "resident-advisor",
          kind: "listing-platform",
          notes: "",
        },
      },
    });
  }

  await page.reload();
  await page.getByRole("region", { name: / source owner$/ }).first().waitFor();
  await waitForAnimations(page);
  return page;
}

export const shots: readonly Shot[] = [
  {
    name: "sources-top",
    title: "Sources, top of the page",
    path: "/admin/sources",
    capture: async (page) => {
      await seedDirectory(page);
      return undefined;
    },
  },
  {
    name: "targets-directory",
    title: "Targets by Owner directory",
    path: "/admin/sources",
    capture: async (page) => {
      await seedDirectory(page);
      return page.getByRole("region", { name: "Targets by Owner" });
    },
  },
];
