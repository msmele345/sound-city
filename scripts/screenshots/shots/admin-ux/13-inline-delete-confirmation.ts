import type { Locator, Page } from "playwright";

import type { Shot } from "../../plan";

const firstVenue = (page: Page) =>
  page.getByRole("listitem", { name: / venue record$/ }).first();

const firstTarget = (page: Page) =>
  page.getByRole("listitem", { name: / source target$/ }).first();

const firstOwner = (page: Page) =>
  page.getByRole("region", { name: / source owner$/ }).first();

/**
 * The screenshot fixture starts with no source owners. Adds one owner with a
 * target through the admin API, once per server, then reloads the page.
 */
async function withSources(page: Page) {
  const api = new URL("/api/admin/source-targets", page.url()).toString();
  const existing = (await (await page.request.get(`${api}?city=chicago`)).json()) as {
    owners: unknown[];
  };
  if (existing.owners.length === 0) {
    const created = await page.request.post(api, {
      data: {
        entity: "sourceOwner",
        input: {
          cityId: "city_chicago",
          name: "smartbar",
          slug: "smartbar",
          kind: "venue",
          notes: "",
        },
      },
    });
    const { owner } = (await created.json()) as { owner: { id: string } };
    await page.request.post(api, {
      data: {
        entity: "sourceTarget",
        input: {
          cityId: "city_chicago",
          ownerId: owner.id,
          url: "https://smartbarchicago.com/calendar",
          sourceType: "official-venue-calendar",
          parserStrategy: "venue-calendar",
          trustLevel: "primary",
          enabled: true,
          confidenceAdjustment: 0,
          healthStatus: "healthy",
          refreshCadence: "daily",
          notes: "",
        },
      },
    });
  }
  await page.reload();
  return page;
}

async function openConfirm(region: Locator) {
  await region.getByRole("button", { name: /^Delete / }).first().click();
  return region;
}

export const shots: readonly Shot[] = [
  {
    name: "venue-row",
    title: "venue row",
    path: "/admin?section=venues",
    capture: async (page) => firstVenue(page),
  },
  {
    name: "venue-delete-confirm",
    title: "venue delete, confirming",
    path: "/admin?section=venues",
    sides: ["after"],
    capture: (page) => openConfirm(firstVenue(page)),
  },
  {
    name: "target-row",
    title: "source target row",
    path: "/admin/sources",
    capture: async (page) => firstTarget(await withSources(page)),
  },
  {
    name: "target-delete-confirm",
    title: "source target delete, confirming",
    path: "/admin/sources",
    sides: ["after"],
    capture: async (page) => openConfirm(firstTarget(await withSources(page))),
  },
  {
    name: "owner-delete-confirm",
    title: "source owner delete, confirming",
    path: "/admin/sources",
    sides: ["after"],
    capture: async (page) => {
      const owner = firstOwner(await withSources(page));
      await owner
        .getByRole("button", { name: /^Delete .* source owner$/ })
        .click();
      return owner;
    },
  },
];
