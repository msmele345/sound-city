import type { Page } from "playwright";

import type { Shot } from "../../plan";

/** Outlasts the show's 2.4 s arrival fade (`.rig-arrive` in globals.css). */
const arrivalFadeMs = 2600;

/** Waits for the catalog, then out the arrival fade when the show is up. */
async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  if (await page.locator('[data-rig-mode="show"]').count()) {
    await page.waitForTimeout(arrivalFadeMs);
  }
}

/**
 * Shots at one width share a page, so the stored choice carries over: only
 * click when Lights is still on. Moving the pointer away drops the hover
 * style, which matches the pressed style and would hide the off state.
 */
async function turnLightsOff(page: Page) {
  await settle(page);
  const lights = page.getByRole("button", { name: "Lights", pressed: true });
  if (await lights.count()) await lights.click();
  await page.mouse.move(0, 0);
  // Let the button's 150 ms color transition finish.
  await page.waitForTimeout(300);
}

export const shots: readonly Shot[] = [
  {
    name: "for-you-lights-on",
    title: "For You, Lights on (Red room)",
    path: "/?rig-at=90",
    capture: async (page) => {
      await settle(page);
      return undefined;
    },
  },
  {
    name: "masthead",
    title: "Masthead with the Lights button",
    path: "/?rig-at=90",
    capture: async (page) => {
      await settle(page);
      return page.locator("header#dashboard");
    },
  },
  {
    name: "for-you-house-lights",
    title: "For You, Lights off (house lights)",
    path: "/?rig-at=90",
    sides: ["after"],
    capture: async (page) => {
      await turnLightsOff(page);
      return undefined;
    },
  },
  {
    name: "for-you-house-lights-reloaded",
    title: "For You, reloaded with Lights off",
    path: "/?rig-at=90",
    sides: ["after"],
    capture: async (page) => {
      await turnLightsOff(page);
      await page.reload();
      await settle(page);
      return undefined;
    },
  },
  {
    name: "events",
    title: "Events, no Lights button",
    path: "/events",
    capture: async (page) => {
      await page.waitForLoadState("networkidle");
      return undefined;
    },
  },
];
