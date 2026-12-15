import type { Page } from "playwright";

import type { Shot, Viewport } from "../../plan";
import { rigPins } from "../../rig-ceilings-plan";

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

/** Scroll into the feed: below lg the rig stops; above it, beams carry on down the gutters. */
async function scrolledIntoFeed(page: Page) {
  await lightsOn(page);
  await page.evaluate(() => window.scrollTo(0, Math.round(window.innerHeight * 0.9)));
  await flushFrames(page);
  await page.waitForTimeout(200);
  await flushFrames(page);
  return undefined;
}

const holdPins = rigPins.filter((pin) => pin.kind === "hold");
const convergePins = rigPins.filter((pin) => pin.kind === "converge");
const changePins = rigPins.filter((pin) => pin.kind === "change");

const redHold = holdPins.find((pin) => pin.look === "red-room")!;
const cyanHold = holdPins.find((pin) => pin.look === "cyan-cut")!;
const redConverge = convergePins.find((pin) => pin.look === "red-room")!;
const redToCyan = changePins.find((pin) => pin.from === "red-room")!;

export const shots: readonly Shot[] = [
  {
    name: "for-you-red-room-hold",
    title:
      "For You, top of page (Red room mid-hold: phone room has 4 rows, 8 heads, 24 lenses, back wall, no battens; nav and For You on the first screen at 375×812)",
    path: `/?rig-at=${redHold.seconds}`,
    capture: (page) => lightsOn(page),
  },
  {
    name: "for-you-red-room-converge",
    title: `For You, ${redConverge.label} (beams meet behind the wordmark; desktop 0.4 scale, phone 0.3 scale)`,
    path: `/?rig-at=${redConverge.seconds}`,
    capture: (page) => lightsOn(page),
  },
  {
    name: "for-you-roll-red-cyan",
    title: `For You, mid rolling dark change (${redToCyan.label}): measured with the converge peak against the 4 ms GPU budget`,
    path: `/?rig-at=${redToCyan.seconds}`,
    capture: (page) => lightsOn(page),
  },
  {
    name: "for-you-cyan-cut-scrolled",
    title:
      "For You, scrolled into the feed (Cyan cut mid-hold: below lg the rig stops drawing once the stage is gone)",
    path: `/?rig-at=${cyanHold.seconds}`,
    capture: scrolledIntoFeed,
  },
];
