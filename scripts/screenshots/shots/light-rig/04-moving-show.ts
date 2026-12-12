import type { Page } from "playwright";

import type { Shot } from "../../plan";

/** Outlasts the show's 2.4 s arrival fade and the masthead's rise. */
const arrivalFadeMs = 2800;
/** Outlasts the 1 s Lights-off ease into parked house lights. */
const lightsOffFadeMs = 1400;

async function settle(page: Page, reducedMotion = false) {
  await page.emulateMedia({
    reducedMotion: reducedMotion ? "reduce" : "no-preference",
  });
  await page.waitForLoadState("networkidle");
  await page.waitForSelector('[data-rig]:not([data-rig="pending"])', {
    state: "attached",
  });
  if (!reducedMotion && (await page.locator('[data-rig-mode="show"]').count())) {
    await page.waitForTimeout(arrivalFadeMs);
  }
}

async function ensureLightsOn(page: Page, reducedMotion = false) {
  await settle(page, reducedMotion);
  const lights = page.getByRole("button", { name: "Lights", pressed: false });
  if (await lights.count()) {
    await lights.click();
    await page.mouse.move(0, 0);
    await settle(page, reducedMotion);
  }
  return undefined;
}

async function turnLightsOff(page: Page) {
  await settle(page, false);
  const lights = page.getByRole("button", { name: "Lights", pressed: true });
  if (await lights.count()) await lights.click();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(lightsOffFadeMs);
  return undefined;
}

export const shots: readonly Shot[] = [
  {
    name: "for-you-red-room-phrase-mid",
    title: "For You, Red room mid-phrase (beams swept + frame at peak)",
    path: "/?rig-at=105",
    capture: (page) => ensureLightsOn(page, false),
  },
  {
    name: "for-you-crossfade-red-violet",
    title: "For You, mid-crossfade (Red room -> Violet haze)",
    path: "/?rig-at=175",
    capture: (page) => ensureLightsOn(page, false),
  },
  {
    name: "for-you-crossfade-split-cold",
    title: "For You, mid-crossfade (Split -> Cold)",
    path: "/?rig-at=535",
    capture: (page) => ensureLightsOn(page, false),
  },
  {
    name: "for-you-reduced-motion",
    title: "For You, reduced motion still (pinned during crossfade window)",
    path: "/?rig-at=175",
    capture: async (page) => {
      await ensureLightsOn(page, true);
      await page.waitForTimeout(200);
      return undefined;
    },
  },
  {
    name: "for-you-house-lights",
    title: "For You, Lights off (parked house lights after 1 s ease)",
    path: "/?rig-at=90",
    capture: turnLightsOff,
  },
];
