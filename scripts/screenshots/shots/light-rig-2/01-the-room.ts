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

const holdPins = rigPins.filter((pin) => pin.kind === "hold");
const redHold = holdPins.find((pin) => pin.look === "red-room")!;
const violetHold = holdPins.find((pin) => pin.look === "violet-haze")!;
const coldHold = holdPins.find((pin) => pin.look === "cold")!;

export const shots: readonly Shot[] = [
  {
    name: "for-you-red-room",
    title: "For You, Red room at mid-hold",
    path: `/?rig-at=${redHold.seconds}`,
    capture: (page) => lightsOn(page),
  },
  {
    name: "for-you-violet-haze",
    title: "For You, Violet haze at mid-hold",
    path: `/?rig-at=${violetHold.seconds}`,
    capture: (page) => lightsOn(page),
  },
  {
    name: "for-you-cold",
    title: "For You, Cold at mid-hold",
    path: `/?rig-at=${coldHold.seconds}`,
    capture: (page) => lightsOn(page),
  },
  {
    name: "for-you-lights-off",
    title: "For You, Lights off (house lights)",
    path: `/?rig-at=${redHold.seconds}`,
    capture: lightsOff,
  },
  {
    name: "for-you-reduced-motion",
    title: "For You, reduce motion (still frame)",
    path: `/?rig-at=${violetHold.seconds}`,
    capture: (page) => lightsOn(page, true),
  },
];
