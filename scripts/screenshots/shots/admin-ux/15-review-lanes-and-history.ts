import type { Page } from "playwright";

import type { Shot } from "../../plan";

type ReviewItem = { id: string; status: string; lane: string };

/**
 * The screenshot fixture starts with no source targets or review items. Adds
 * one owner with a dev-static target, runs one refresh, then approves the
 * new-event item and rejects the stale task through the admin API so the
 * lanes have history. Once per server.
 *
 * The dev store lives in memory and is rebuilt when a route first compiles,
 * so the review-items route is compiled (with an empty request) before any
 * data is written.
 */
async function withReviewItems(page: Page) {
  const sourcesApi = new URL("/api/admin/source-targets", page.url()).toString();
  const runsApi = new URL("/api/admin/refresh-runs", page.url()).toString();
  const reviewApi = new URL("/api/admin/review-items", page.url()).toString();
  const existing = (await (
    await page.request.get(`${runsApi}?city=chicago`)
  ).json()) as { runs: unknown[] };

  if (existing.runs.length === 0) {
    await page.request.post(reviewApi, { data: {} });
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
    await page.request.post(sourcesApi, {
      data: {
        entity: "sourceTarget",
        input: {
          cityId: "city_chicago",
          ownerId: owner.id,
          url: "https://fixtures.test/warehouse-calendar",
          sourceType: "official-venue-calendar",
          parserStrategy: "dev-static",
          trustLevel: "primary",
          enabled: true,
          confidenceAdjustment: 0,
          healthStatus: "healthy",
          refreshCadence: "daily",
          notes: "",
        },
      },
    });
    await page.request.post(`${runsApi}?city=chicago`);

    const { reviewItems } = (await (
      await page.request.get(`${runsApi}?city=chicago`)
    ).json()) as { reviewItems: ReviewItem[] };
    const pending = (lane: string) =>
      reviewItems.find((item) => item.status === "pending" && item.lane === lane);
    const toApprove = pending("new-event");
    const toReject = pending("stale-task");
    if (toApprove) {
      await page.request.post(reviewApi, {
        data: { action: "approve", id: toApprove.id },
      });
    }
    if (toReject) {
      await page.request.post(reviewApi, {
        data: {
          action: "reject",
          id: toReject.id,
          reason: "The event is still on the venue calendar",
          notes: "Checked the Smartbar calendar on Friday.",
        },
      });
    }
  }

  await page.reload();
  return page;
}

const lanes = (page: Page) =>
  page.getByRole("region", { name: "Review lanes", exact: true });

/** Picks a status filter. The base has lowercase buttons, the change a radio group. */
async function showStatus(page: Page, label: "All" | "Rejected") {
  const radio = page.getByRole("radio", { name: label });
  if (await radio.count()) {
    // Checked follows the URL, which updates after the router applies the click.
    await radio.click();
    await page.getByRole("radio", { name: label, checked: true }).waitFor();
    // Let the 150ms press color fade on the old option finish.
    await page.waitForTimeout(200);
  } else {
    await lanes(page)
      .getByRole("button", { name: label.toLowerCase(), exact: true })
      .click();
  }
}

/** Opens the first item in a lane by clicking its title. */
async function openFirstItem(page: Page, lane: string) {
  const region = page.getByRole("region", { name: `${lane} lane` });
  await region.getByRole("listitem").first().getByRole("button").first().click();
  return region;
}

export const shots: readonly Shot[] = [
  {
    name: "review-lanes",
    title: "review lanes, pending",
    path: "/admin/review",
    capture: async (page) => {
      await withReviewItems(page);
      await lanes(page).getByRole("listitem").first().waitFor();
      return lanes(page);
    },
  },
  {
    name: "pending-item-open",
    title: "pending item, opened",
    path: "/admin/review",
    capture: async (page) => {
      await withReviewItems(page);
      await lanes(page).getByRole("listitem").first().waitFor();
      return openFirstItem(page, "Proposed update");
    },
  },
  {
    name: "review-history",
    title: "all statuses, with history",
    path: "/admin/review",
    capture: async (page) => {
      await withReviewItems(page);
      await lanes(page).getByRole("listitem").first().waitFor();
      await showStatus(page, "All");
      return lanes(page);
    },
  },
  {
    name: "rejected-item-open",
    title: "rejected item, opened",
    path: "/admin/review",
    capture: async (page) => {
      await withReviewItems(page);
      await lanes(page).getByRole("listitem").first().waitFor();
      await showStatus(page, "Rejected");
      return openFirstItem(page, "Stale task");
    },
  },
];
