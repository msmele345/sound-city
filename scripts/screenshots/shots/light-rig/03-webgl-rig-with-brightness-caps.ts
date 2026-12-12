import type { Page } from "playwright";

import type { Shot } from "../../plan";

/** Outlasts the show's 2.4 s arrival fade and the masthead's rise. */
const arrivalFadeMs = 2800;

/**
 * Waits for the catalog and the renderer, then out the arrival fade. The base
 * branch only has the still; this branch draws on WebGL wherever WebGL2 exists.
 */
async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.waitForSelector('[data-rig]:not([data-rig="pending"])', { state: "attached" });
  if (await page.locator('[data-rig-mode="show"]').count()) {
    await page.waitForTimeout(arrivalFadeMs);
  }
}

/** Shots at one width share a page, so only click when Lights is still on. */
async function turnLightsOff(page: Page) {
  await settle(page);
  const lights = page.getByRole("button", { name: "Lights", pressed: true });
  if (await lights.count()) await lights.click();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(300);
}

/** Shots at one width share a page: turn Lights back on if a shot left it off. */
async function lookShot(page: Page) {
  await settle(page);
  const lights = page.getByRole("button", { name: "Lights", pressed: false });
  if (await lights.count()) {
    await lights.click();
    await page.mouse.move(0, 0);
    await settle(page);
  }
  return undefined;
}

const lookPins = [
  { name: "red-room", title: "Red room", seconds: 90 },
  { name: "violet-haze", title: "Violet haze", seconds: 270 },
  { name: "split", title: "Split", seconds: 450 },
  { name: "cold", title: "Cold", seconds: 630 },
];

export const shots: readonly Shot[] = [
  ...lookPins.map(
    (pin): Shot => ({
      name: `for-you-${pin.name}`,
      title: `For You, ${pin.title}`,
      path: `/?rig-at=${pin.seconds}`,
      capture: lookShot,
    }),
  ),
  {
    name: "wordmark-red-room",
    title: "Wordmark crop, Red room",
    path: "/?rig-at=90",
    capture: async (page) => {
      await lookShot(page);
      return page.locator("header#dashboard");
    },
  },
  {
    name: "for-you-feed-split",
    title: "For You scrolled into the feed, Split",
    path: "/?rig-at=450",
    capture: async (page) => {
      await lookShot(page);
      await page.evaluate(() => {
        const main = document.querySelector("main")!;
        window.scrollTo(0, main.getBoundingClientRect().top + scrollY - 120);
      });
      await page.waitForTimeout(300);
      return undefined;
    },
  },
  {
    name: "for-you-house-lights",
    title: "For You, Lights off (house lights)",
    path: "/?rig-at=90",
    capture: async (page) => {
      await turnLightsOff(page);
      return undefined;
    },
  },
];
