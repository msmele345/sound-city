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

async function lightsOff(page: Page) {
  await settle(page, false);
  await page.waitForTimeout(arrivalFadeMs);
  const on = page.getByRole("button", { name: "Lights", pressed: true });
  if (await on.count()) await on.click();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(lightsOffFadeMs);
  await flushFrames(page);
  return undefined;
}

/** Scroll into the feed: beams carry on down the gutters, the floor only a tint. */
async function scrolledIntoFeed(page: Page) {
  await lightsOn(page);
  await page.evaluate(() => window.scrollTo(0, Math.round(window.innerHeight * 0.9)));
  await flushFrames(page);
  await page.waitForTimeout(200);
  await flushFrames(page);
  return undefined;
}

/** Bar 8 of a look: the phrase arc is still low, so only the base heads are lit. */
const buildSeconds = 8 * 1.875;

const holdPins = rigPins.filter((pin) => pin.kind === "hold");
const redHold = holdPins.find((pin) => pin.look === "red-room")!;
const violetHold = holdPins.find((pin) => pin.look === "violet-haze")!;

const convergePins = rigPins.filter((pin) => pin.kind === "converge");
const cyanConverge = convergePins.find((pin) => pin.look === "cyan-cut")!;

const changePins = rigPins.filter((pin) => pin.kind === "change");
const redToCyan = changePins.find((pin) => pin.from === "red-room")!;

const convergeShots: Shot[] = convergePins.map((pin) => ({
  name: `for-you-${pin.look}-converge`,
  title: `For You, ${pin.label} peak (beams meet behind the wordmark, every hero head lit)`,
  path: `/?rig-at=${pin.seconds}`,
  capture: (page) => lightsOn(page),
}));

export const shots: readonly Shot[] = [
  {
    name: "for-you-red-room-build",
    title: "For You, Red room at bar 8 (phrase arc low: base heads only, haze and lenses down)",
    path: `/?rig-at=${buildSeconds}`,
    capture: (page) => lightsOn(page),
  },
  {
    name: "for-you-red-room-hold",
    title: `For You, ${redHold.label} at mid-hold (bar 48, the arc building toward the converge)`,
    path: `/?rig-at=${redHold.seconds}`,
    capture: (page) => lightsOn(page),
  },
  ...convergeShots,
  {
    name: "for-you-cyan-cut-converge-scrolled",
    title: `For You, ${cyanConverge.label} scrolled into the feed (beams down the gutters, tint behind the column)`,
    path: `/?rig-at=${cyanConverge.seconds}`,
    capture: scrolledIntoFeed,
  },
  {
    name: "for-you-roll-red-cyan",
    title: `For You, mid rolling dark change (${redToCyan.label}): heads dark with their rows, front to back`,
    path: `/?rig-at=${redToCyan.seconds}`,
    capture: (page) => lightsOn(page),
  },
  {
    name: "for-you-lights-off",
    title: "For You, Lights off (heads off, bare truss at 15%)",
    path: `/?rig-at=${redHold.seconds}`,
    capture: lightsOff,
  },
  {
    name: "for-you-reduced-motion",
    title: "For You, reduce motion (the converge pose held still: beams meeting behind the wordmark)",
    path: `/?rig-at=${violetHold.seconds}`,
    capture: (page) => lightsOn(page, true),
  },
];
