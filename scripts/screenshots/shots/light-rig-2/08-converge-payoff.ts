import type { Page } from "playwright";

import type { Shot, Viewport } from "../../plan";
import { looks } from "../../../../src/components/dashboard/rig/looks";
import { barSeconds, lookWindowSeconds, rigPins } from "../../rig-ceilings-plan";

/** Light Rig 2 checks three widths: desktop (1440), lg boundary (1024), and phone (375). */
export const viewports: readonly Viewport[] = [
  { tag: "1440", label: "1440×900", width: 1440, height: 900, touch: false },
  { tag: "1024", label: "1024×768", width: 1024, height: 768, touch: false },
  { tag: "375", label: "375×812", width: 375, height: 812, touch: true },
];

/** Outlasts the show's 2.4 s arrival fade and the masthead's rise. */
const arrivalFadeMs = 2800;

async function settle(page: Page, reducedMotion: boolean) {
  await page.emulateMedia({
    reducedMotion: reducedMotion ? "reduce" : "no-preference",
  });
  await page.waitForLoadState("networkidle");
  await page.waitForSelector('[data-rig]:not([data-rig="pending"])', {
    state: "attached",
  });
}

async function flushFrames(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        requestAnimationFrame(() => requestAnimationFrame(() => done()));
      }),
  );
}

/** Shots at one width share a page, so Lights may be off from the shot before. */
async function lightsOn(page: Page, reducedMotion = false) {
  await settle(page, reducedMotion);
  const off = page.getByRole("button", { name: "Lights", pressed: false });
  if (await off.count()) await off.click();
  await page.mouse.move(0, 0);
  if (!reducedMotion) await page.waitForTimeout(arrivalFadeMs);
  await flushFrames(page);
  return undefined;
}

/** Bar 65 of a look: the gather is a bar old. On develop this is where the gutters swing hardest. */
const gatherBars = 65;

const convergePins = rigPins.filter((pin) => pin.kind === "converge");
const violetConverge = convergePins.find((pin) => pin.look === "violet-haze")!;

const convergeShots: Shot[] = convergePins.map((pin) => ({
  name: `for-you-${pin.look}-converge`,
  title: `For You, ${pin.label} peak at bar 72 (beams cross in the fly space above the wordmark and pool on it)`,
  path: `/?rig-at=${pin.seconds}`,
  capture: (page) => lightsOn(page),
}));

const gatherShots: Shot[] = looks.map((look, n) => ({
  name: `for-you-${look.id}-gather`,
  title: `For You, ${look.name} at bar ${gatherBars} (inner front heads gathering first, gutters still lit)`,
  path: `/?rig-at=${n * lookWindowSeconds + gatherBars * barSeconds}`,
  capture: (page) => lightsOn(page),
}));

export const shots: readonly Shot[] = [
  ...convergeShots,
  ...gatherShots,
  {
    name: "for-you-reduced-motion",
    title: "For You, reduce motion (the converge pose held still: beams crossing above the wordmark)",
    path: `/?rig-at=${violetConverge.seconds}`,
    capture: (page) => lightsOn(page, true),
  },
];
