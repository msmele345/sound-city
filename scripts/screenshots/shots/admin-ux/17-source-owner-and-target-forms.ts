import type { Locator, Page } from "playwright";

import type { Shot } from "../../plan";

async function seedSourceOwnerAndReload(page: Page) {
  const api = new URL("/api/admin/source-targets", page.url()).toString();
  const existing = (await (await page.request.get(`${api}?city=chicago`)).json()) as {
    owners: unknown[];
  };
  if (existing.owners.length === 0) {
    const created = await page.request.post(api, {
      data: {
        entity: "sourceOwner",
        input: { cityId: "city_chicago", name: "smartbar", slug: "smartbar", kind: "venue", notes: "" },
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
  await page.getByRole("region", { name: / source owner$/ }).first().waitFor();
  await waitForAnimations(page);
  return page;
}

async function waitForAnimations(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
}

async function openCreateFormIfCollapsed(page: Page, button: string, form: string) {
  await seedSourceOwnerAndReload(page);
  const toggle = page.getByRole("button", { name: button });
  if (await toggle.count()) await toggle.click();
  return page.getByRole("form", { name: form });
}

async function openEditButtonOrBaseSummary(target: Locator) {
  const edit = target.getByRole("button", { name: /^Edit / });
  if (await edit.count()) await edit.click();
  else await target.locator("summary").click();
}

export const shots: readonly Shot[] = [
  {
    name: "sources-top",
    title: "Sources, top of the page",
    path: "/admin/sources",
    capture: async (page) => {
      await seedSourceOwnerAndReload(page);
      return undefined;
    },
  },
  {
    name: "owner-create",
    title: "create source owner",
    path: "/admin/sources",
    capture: (page) => openCreateFormIfCollapsed(page, "New source owner", "Create source owner"),
  },
  {
    name: "target-create",
    title: "create source target",
    path: "/admin/sources",
    capture: (page) => openCreateFormIfCollapsed(page, "New source target", "Create source target"),
  },
  {
    name: "target-edit",
    title: "edit source target",
    path: "/admin/sources",
    capture: async (page) => {
      await seedSourceOwnerAndReload(page);
      const target = page.getByRole("listitem", { name: / source target$/ }).first();
      await openEditButtonOrBaseSummary(target);
      return target;
    },
  },
];
