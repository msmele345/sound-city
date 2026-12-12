import type { Page } from "playwright";

import type { Shot } from "../../plan";

/** Outlasts the show's 2.4 s arrival fade and the masthead's rise. */
const arrivalFadeMs = 2800;

async function settle(page: Page) {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.waitForLoadState("networkidle");
  await page.waitForSelector('[data-rig]:not([data-rig="pending"])', {
    state: "attached",
  });
  const lights = page.getByRole("button", { name: "Lights", pressed: false });
  if (await lights.count()) {
    await lights.click();
    await page.mouse.move(0, 0);
  }
  await page.waitForTimeout(arrivalFadeMs);
}

export const shots: readonly Shot[] = [
  {
    name: "for-you-top",
    title: "For You, top of the page (phone renders at a lower scale)",
    path: "/?rig-at=105",
    capture: async (page) => {
      await settle(page);
      return undefined;
    },
  },
  {
    name: "for-you-feed",
    title: "For You, scrolled into the feed (phone stops on a static floor)",
    path: "/?rig-at=105",
    capture: async (page) => {
      await settle(page);
      await page.evaluate(() =>
        document.querySelector("main")!.scrollIntoView({ block: "start", behavior: "instant" }),
      );
      await page.waitForTimeout(600);
      return undefined;
    },
  },
];
