import type { Page } from "playwright";

import type { Shot } from "../../plan";

async function openCreate(page: Page, button: string, form: string) {
  await page.getByRole("button", { name: button }).click();
  return page.getByRole("form", { name: form });
}

async function openFirstEdit(page: Page) {
  await page.getByRole("button", { name: /^Edit / }).first().click();
  return page.getByRole("form", { name: /^Edit / }).first();
}

export const shots: readonly Shot[] = [
  {
    name: "event-create",
    title: "event create",
    path: "/admin?section=events",
    capture: (page) => openCreate(page, "New event", "Create event"),
  },
  {
    name: "link-create",
    title: "link create",
    path: "/admin?section=links",
    capture: (page) => openCreate(page, "New artist link", "Create artist link"),
  },
  {
    name: "signal-create",
    title: "signal create",
    path: "/admin?section=signals",
    capture: (page) => openCreate(page, "New venue signal", "Create venue signal"),
  },
  {
    name: "signal-create-unchosen",
    title: "signal create, no venue",
    path: "/admin?section=signals",
    sides: ["after"],
    capture: async (page) => {
      const form = await openCreate(page, "New venue signal", "Create venue signal");
      // checkValidity fires the invalid event without the browser's own bubble.
      await form.evaluate((element: HTMLFormElement) => element.checkValidity());
      return form;
    },
  },
  {
    name: "link-edit",
    title: "link edit",
    path: "/admin?section=links",
    capture: openFirstEdit,
  },
];
