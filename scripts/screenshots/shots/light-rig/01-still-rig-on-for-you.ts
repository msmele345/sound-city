import type { Page } from "playwright";

import type { Shot } from "../../plan";

/** Waits for the catalog, then out the 2.4 s arrival fade. Before the rig existed, there is no fade. */
async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  if (await page.locator("[data-rig]").count()) await page.waitForTimeout(2600);
  return undefined;
}

/** `?rig-at=` pins each look at mid-hold. */
const lookShots = [
  { name: "for-you-red-room", title: "For You, Red room", at: 90 },
  { name: "for-you-violet-haze", title: "For You, Violet haze", at: 270 },
  { name: "for-you-split", title: "For You, Split", at: 450 },
  { name: "for-you-cold", title: "For You, Cold", at: 630 },
];

export const shots: readonly Shot[] = [
  ...lookShots.map(
    ({ name, title, at }, i): Shot => ({
      name,
      title,
      path: `/?rig-at=${at}`,
      // develop has no rig, so one before shot of For You is enough.
      sides: i === 0 ? ["before", "after"] : ["after"],
      capture: settle,
    }),
  ),
  {
    name: "for-you-scrolled",
    title: "For You, scrolled into the feed",
    path: "/?rig-at=90",
    capture: async (page) => {
      await settle(page);
      await page.evaluate(() => window.scrollTo(0, 600));
      return undefined;
    },
  },
  {
    name: "events",
    title: "Events, no rig",
    path: "/events",
    capture: async (page) => {
      await page.waitForLoadState("networkidle");
      return undefined;
    },
  },
];
