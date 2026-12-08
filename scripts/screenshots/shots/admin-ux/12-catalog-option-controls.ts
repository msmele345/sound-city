import type { Page } from "playwright";

import type { Shot } from "../../plan";

async function openCreate(page: Page, button: string, form: string) {
  await page.getByRole("button", { name: button, exact: true }).click();
  return page.getByRole("form", { name: form, exact: true });
}

async function openFirstEdit(page: Page) {
  await page.getByRole("button", { name: /^Edit / }).first().click();
  return page.getByRole("form", { name: /^Edit / }).first();
}

export const shots: readonly Shot[] = [
  {
    name: "artist-create",
    title: "artist create",
    path: "/admin?section=artists",
    capture: (page) => openCreate(page, "New artist", "Create artist"),
  },
  {
    name: "artist-create-chosen",
    title: "artist create, styles chosen",
    path: "/admin?section=artists",
    sides: ["after"],
    capture: async (page) => {
      const form = await openCreate(page, "New artist", "Create artist");
      await form.getByRole("checkbox", { name: "Showcase artist" }).check();
      await form.getByRole("checkbox", { name: "techno", exact: true }).check();
      await form.getByRole("checkbox", { name: "acid", exact: true }).check();
      await form.getByLabel("Custom style").fill("ballroom");
      await form.getByRole("button", { name: "Add style" }).click();
      // The clicks scroll the page, which pins the sticky nav over the form.
      await page.evaluate(() => window.scrollTo(0, 0));
      return form;
    },
  },
  {
    name: "artist-edit",
    title: "artist edit",
    path: "/admin?section=artists",
    capture: openFirstEdit,
  },
  {
    name: "event-edit",
    title: "event edit",
    path: "/admin?section=events",
    capture: openFirstEdit,
  },
  {
    name: "link-create",
    title: "link create",
    path: "/admin?section=links",
    capture: (page) => openCreate(page, "New artist link", "Create artist link"),
  },
  {
    name: "signal-edit",
    title: "signal edit",
    path: "/admin?section=signals",
    capture: openFirstEdit,
  },
];
