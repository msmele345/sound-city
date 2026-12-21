import type { Page } from "playwright";

import type { Shot, Viewport } from "../../plan";
import { rigPins, type RigPin } from "../../rig-ceilings-plan";

/** Light Rig 3 checks three widths: desktop (1440), lg boundary (1024), and phone (375). */
export const viewports: readonly Viewport[] = [
  { tag: "1440", label: "1440×900", width: 1440, height: 900, touch: false },
  { tag: "1024", label: "1024×768", width: 1024, height: 768, touch: false },
  { tag: "375", label: "375×812", width: 375, height: 812, touch: true },
];

/** Outlasts the show's 2.4 s arrival fade and the masthead's rise. */
const arrivalFadeMs = 2800;
/** Outlasts the 1 s Lights-off ease into parked house lights. */
const lightsOffFadeMs = 1400;

async function settle(page: Page) {
  await page.emulateMedia({ reducedMotion: "no-preference" });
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
async function lightsOn(page: Page) {
  await settle(page);
  const off = page.getByRole("button", { name: "Lights", pressed: false });
  if (await off.count()) await off.click();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(arrivalFadeMs);
  await flushFrames(page);
  return undefined;
}

async function lightsOff(page: Page) {
  await settle(page);
  await page.waitForTimeout(arrivalFadeMs);
  const on = page.getByRole("button", { name: "Lights", pressed: true });
  if (await on.count()) await on.click();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(lightsOffFadeMs);
  await flushFrames(page);
  return undefined;
}

function slug(label: string) {
  return label.toLowerCase().replace(/→/g, "to").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function pinShot(pin: RigPin): Shot {
  const what =
    pin.kind === "hold" ? "mid-hold" : pin.kind === "converge" ? "converge peak, bar 72" : "rolling dark change";
  return {
    name: `for-you-${slug(pin.label)}`,
    title: `For You, ${pin.kind === "hold" ? pin.label : pin.label.replace(/ converge$/, "")} at ${what}`,
    path: `/?rig-at=${pin.seconds}`,
    capture: (page) => lightsOn(page),
  };
}

/** Every look at mid-hold and at its converge peak: the wall hangs dark in each, and the beams cross in front of it at bar 72. */
const lookShots = rigPins.filter((pin) => pin.kind !== "change").map(pinShot);

/** One rolling dark change: the wall's edge dims and returns with row 1. */
const changePin = rigPins.find((pin) => pin.kind === "change" && pin.from === "violet-haze")!;
const changeShot = pinShot(changePin);

const redHold = rigPins.find((pin) => pin.kind === "hold" && pin.look === "red-room")!;

export const shots: readonly Shot[] = [
  ...lookShots,
  changeShot,
  {
    name: "for-you-lights-off",
    title: "For You, Lights off (house lights)",
    path: `/?rig-at=${redHold.seconds}`,
    capture: lightsOff,
  },
];
