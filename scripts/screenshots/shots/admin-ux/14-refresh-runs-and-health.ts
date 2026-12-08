import type { Page } from "playwright";

import type { Shot } from "../../plan";

/**
 * The screenshot fixture starts with no source targets or refresh runs. Adds
 * one owner with a dev-static target that succeeds and an unreachable target
 * that fails, runs one refresh through the admin API, then reloads the page.
 * Once per server.
 */
async function withRuns(page: Page) {
  const sourcesApi = new URL("/api/admin/source-targets", page.url()).toString();
  const runsApi = new URL("/api/admin/refresh-runs", page.url()).toString();
  const existing = (await (
    await page.request.get(`${runsApi}?city=chicago`)
  ).json()) as { runs: unknown[] };

  if (existing.runs.length === 0) {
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
    const target = (url: string, parserStrategy: string) =>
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
          },
        },
      });
    await target("https://fixtures.test/warehouse-calendar", "dev-static");
    await target("https://calendar.invalid/chicago.ics", "venue-calendar");
    await page.request.post(`${runsApi}?city=chicago`);
  }

  await page.reload();
  return page;
}

const runHistory = (page: Page) =>
  page.getByRole("region", { name: "Refresh run history" });

export const shots: readonly Shot[] = [
  {
    name: "refresh-runs",
    title: "manual refresh and recent runs",
    path: "/admin/review",
    capture: async (page) => {
      await withRuns(page);
      await runHistory(page).getByRole("listitem").first().waitFor();
      return page.getByRole("region", { name: "Manual refresh" }).locator("..");
    },
  },
  {
    name: "run-logs-open",
    title: "run logs, opened",
    path: "/admin/review",
    sides: ["after"],
    capture: async (page) => {
      await withRuns(page);
      await runHistory(page)
        .getByRole("button", { name: /^Logs \(\d+\)/ })
        .first()
        .click();
      return runHistory(page);
    },
  },
  {
    name: "source-health",
    title: "source health",
    path: "/admin/review",
    capture: async (page) => {
      await withRuns(page);
      return page.getByRole("region", { name: "Source health", exact: true });
    },
  },
];
