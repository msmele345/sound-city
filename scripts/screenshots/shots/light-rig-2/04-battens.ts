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

/** Scroll into the feed: the front battens run on down the gutters, the floor only a tint. */
async function scrolledIntoFeed(page: Page) {
  await lightsOn(page);
  await page.evaluate(() => window.scrollTo(0, Math.round(window.innerHeight * 0.9)));
  await flushFrames(page);
  await page.waitForTimeout(200);
  await flushFrames(page);
  return undefined;
}

const holdPins = rigPins.filter((pin) => pin.kind === "hold");
const redHold = holdPins.find((pin) => pin.look === "red-room")!;
const cyanHold = holdPins.find((pin) => pin.look === "cyan-cut")!;
const violetHold = holdPins.find((pin) => pin.look === "violet-haze")!;
const greenHold = holdPins.find((pin) => pin.look === "green-rig")!;

const holdShots: Shot[] = holdPins.map((pin) => ({
  name: `for-you-${pin.look}`,
  title: `For You, ${pin.label} at mid-hold (battens hung from every truss row, receding down both walls)`,
  path: `/?rig-at=${pin.seconds}`,
  capture: (page) => lightsOn(page),
}));

const changePins = rigPins.filter((pin) => pin.kind === "change");
const redToCyan = changePins.find((pin) => pin.from === "red-room")!;

export const shots: readonly Shot[] = [
  ...holdShots,
  {
    name: "for-you-cyan-cut-scrolled",
    title: `For You, ${cyanHold.label} scrolled into the feed (front battens down the gutters, tint behind the column)`,
    path: `/?rig-at=${cyanHold.seconds}`,
    capture: scrolledIntoFeed,
  },
  {
    name: "for-you-green-rig-scrolled",
    title: `For You, ${greenHold.label} scrolled into the feed (green battens light the gutters no harder than red)`,
    path: `/?rig-at=${greenHold.seconds}`,
    capture: scrolledIntoFeed,
  },
  {
    name: "for-you-roll-red-cyan",
    title: `For You, mid rolling dark change (${redToCyan.label}): battens dark with their rows, front to back`,
    path: `/?rig-at=${redToCyan.seconds}`,
    capture: (page) => lightsOn(page),
  },
  {
    name: "for-you-lights-off",
    title: "For You, Lights off (battens off, bare truss at 15%)",
    path: `/?rig-at=${redHold.seconds}`,
    capture: lightsOff,
  },
  {
    name: "for-you-reduced-motion",
    title: "For You, reduce motion (battens lit and still)",
    path: `/?rig-at=${violetHold.seconds}`,
    capture: (page) => lightsOn(page, true),
  },
];
