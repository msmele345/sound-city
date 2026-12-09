import type { Page } from "playwright";

import type { Shot } from "../../plan";

type ReviewItem = { id: string; status: string; lane: string };

async function compileReviewItemsRouteBeforeSeeding(page: Page, reviewApi: string) {
  await page.request.post(reviewApi, { data: {} });
}

async function withReviewItems(page: Page) {
  const sourcesApi = new URL("/api/admin/source-targets", page.url()).toString();
  const runsApi = new URL("/api/admin/refresh-runs", page.url()).toString();
  const reviewApi = new URL("/api/admin/review-items", page.url()).toString();
  const existing = (await (
    await page.request.get(`${runsApi}?city=chicago`)
  ).json()) as { runs: unknown[] };

  if (existing.runs.length === 0) {
    await compileReviewItemsRouteBeforeSeeding(page, reviewApi);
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

async function openFirstItem(page: Page, lane: string) {
  const region = page.getByRole("region", { name: `${lane} lane` });
  await region.getByRole("listitem").first().getByRole("button").first().click();
  return region;
}

async function seededLane(page: Page, lane: string) {
  await withReviewItems(page);
  await lanes(page).getByRole("listitem").first().waitFor();
  return openFirstItem(page, lane);
}

export const shots: readonly Shot[] = [
  {
    name: "proposed-update-field-selected",
    title: "proposed update, one field change checked",
    path: "/admin/review",
    capture: async (page) => {
      const region = await seededLane(page, "Proposed update");
      await region.getByRole("checkbox").first().check();
      return region;
    },
  },
  {
    name: "new-event-draft-editor",
    title: "pending new event, draft editor",
    path: "/admin/review",
    capture: async (page) => seededLane(page, "New event"),
  },
  {
    name: "reject-form",
    title: "reject form opened",
    path: "/admin/review",
    capture: async (page) => {
      const region = page.getByRole("region", { name: "New event lane" });
      await withReviewItems(page);
      await region.getByRole("listitem").first().waitFor();
      await region.getByRole("button", { name: "Reject", exact: true }).first().click();
      return region;
    },
  },
];
