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

type StatusLabel = "All" | "Rejected";

async function chooseStatusRadio(page: Page, label: StatusLabel) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("radio", { name: label }).click();
  await page.getByRole("radio", { name: label, checked: true }).waitFor();
}

async function clickBaseStatusButton(page: Page, label: StatusLabel) {
  await lanes(page)
    .getByRole("button", { name: label.toLowerCase(), exact: true })
    .click();
}

async function showStatusOnEitherSide(page: Page, label: StatusLabel) {
  const hasRadios = (await page.getByRole("radio", { name: label }).count()) > 0;
  await (hasRadios ? chooseStatusRadio : clickBaseStatusButton)(page, label);
}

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
      await showStatusOnEitherSide(page, "All");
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
      await showStatusOnEitherSide(page, "Rejected");
      return openFirstItem(page, "Stale task");
    },
  },
];
