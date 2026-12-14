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

const holdShots: Shot[] = holdPins.map((pin) => ({
  name: `for-you-${pin.look}`,
  title: `For You, ${pin.label} at mid-hold (strips in the look's color)`,
  path: `/?rig-at=${pin.seconds}`,
  capture: (page) => lightsOn(page),
}));

const changePins = rigPins.filter((pin) => pin.kind === "change");
const redToCyan = changePins.find((pin) => pin.from === "red-room")!;
const greenToAcid = changePins.find((pin) => pin.from === "green-rig")!;

export const shots: readonly Shot[] = [
  ...holdShots,
  {
    name: "for-you-roll-red-cyan",
    title: `For You, mid rolling dark change (${redToCyan.label}): strips dark row by row`,
    path: `/?rig-at=${redToCyan.seconds}`,
    capture: (page) => lightsOn(page),
  },
  {
    name: "for-you-roll-green-acid",
    title: `For You, mid rolling dark change (${greenToAcid.label}): strips dark row by row`,
    path: `/?rig-at=${greenToAcid.seconds}`,
    capture: (page) => lightsOn(page),
  },
  {
    name: "for-you-lights-off",
    title: "For You, Lights off (strips off, bare truss at 15%)",
    path: `/?rig-at=${redHold.seconds}`,
    capture: lightsOff,
  },
  {
    name: "for-you-reduced-motion",
    title: "For You, reduce motion (strips lit and still)",
    path: `/?rig-at=${violetHold.seconds}`,
    capture: (page) => lightsOn(page, true),
  },
];
