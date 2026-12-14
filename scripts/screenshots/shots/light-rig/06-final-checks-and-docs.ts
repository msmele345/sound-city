import type { Page } from "playwright";

import type { Shot } from "../../plan";
import { rigPins } from "../../rig-ceilings-plan";

/** Outlasts the show's 2.4 s arrival fade and the masthead's rise. */
const arrivalFadeMs = 2800;
/** Outlasts the 1 s Lights-off ease into parked house lights. */
const lightsOffFadeMs = 1400;

async function settle(page: Page, reducedMotion: boolean) {
  await page.emulateMedia({
    reducedMotion: reducedMotion ? "reduce" : "no-preference",
  });
  await page.waitForLoadState("networkidle");
  await page.waitForSelector('[data-rig]:not([data-rig="pending"])', {
    state: "attached",
  });
}

/** Shots at one width share a page, so Lights may be off from the shot before. */
async function lightsOn(page: Page, reducedMotion = false) {
  await settle(page, reducedMotion);
  const off = page.getByRole("button", { name: "Lights", pressed: false });
  if (await off.count()) await off.click();
  await page.mouse.move(0, 0);
  if (!reducedMotion) await page.waitForTimeout(arrivalFadeMs);
  return undefined;
}

async function lightsOff(page: Page) {
  await settle(page, false);
  await page.waitForTimeout(arrivalFadeMs);
  const on = page.getByRole("button", { name: "Lights", pressed: true });
  if (await on.count()) await on.click();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(lightsOffFadeMs);
  return undefined;
}

/** The middle of each look's hold, as the pixel check pins it. */
const holdPins = rigPins.filter((pin) => pin.kind === "hold");
const acidSplitHold = holdPins.find((pin) => pin.look === "acid-split")!;

export const shots: readonly Shot[] = [
  ...holdPins.map(
    (pin): Shot => ({
      name: `for-you-${pin.look}`,
      title: `For You, ${pin.label} at mid-hold`,
      path: `/?rig-at=${pin.seconds}`,
      capture: (page) => lightsOn(page),
    }),
  ),
  {
    name: "for-you-lights-off",
    title: "For You, Lights off (house lights)",
    path: `/?rig-at=${holdPins[0]!.seconds}`,
    capture: lightsOff,
  },
  {
    name: "for-you-reduced-motion",
    title: "For You, reduce motion (still frame of Acid split)",
    path: `/?rig-at=${acidSplitHold.seconds}`,
    capture: (page) => lightsOn(page, true),
  },
];
