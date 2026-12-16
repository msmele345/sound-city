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

/** Scroll into the feed: at lg and up the gutters stay lit; below lg the rig stops. */
async function scrolledIntoFeed(page: Page) {
  await lightsOn(page);
  await page.evaluate(() => window.scrollTo(0, Math.round(window.innerHeight * 0.9)));
  await flushFrames(page);
  await page.waitForTimeout(200);
  await flushFrames(page);
  return undefined;
}

const holds = rigPins.filter((pin) => pin.kind === "hold");
const convergePins = rigPins.filter((pin) => pin.kind === "converge");
const changePins = rigPins.filter((pin) => pin.kind === "change");

const redHold = holds.find((pin) => pin.look === "red-room")!;
const acidHold = holds.find((pin) => pin.look === "acid-split")!;
const coldHold = holds.find((pin) => pin.look === "cold")!;
const violetConverge = convergePins.find((pin) => pin.look === "violet-haze")!;
const greenToAcid = changePins.find((pin) => pin.from === "green-rig")!;

/** Each look at mid-hold, then the converge peak, a mid-roll frame, the feed, Lights off, and reduce motion. */
export const shots: readonly Shot[] = [
  ...holds.map(
    (hold): Shot => ({
      name: `for-you-${hold.look}`,
      title: `For You, ${hold.label} at mid-hold`,
      path: `/?rig-at=${hold.seconds}`,
      capture: (page) => lightsOn(page),
    }),
  ),
  {
    name: "for-you-violet-haze-converge",
    title: `For You, ${violetConverge.label} peak (bar 72: hero beams meet behind the wordmark)`,
    path: `/?rig-at=${violetConverge.seconds}`,
    capture: (page) => lightsOn(page),
  },
  {
    name: "for-you-roll-green-acid",
    title: `For You, mid rolling dark change (${greenToAcid.label}: front rows in the new look, rear rows still dark)`,
    path: `/?rig-at=${greenToAcid.seconds}`,
    capture: (page) => lightsOn(page),
  },
  {
    name: "for-you-cold-scrolled",
    title: "For You, scrolled into the feed (Cold mid-hold: gutters lit at lg and up, rig stopped below)",
    path: `/?rig-at=${coldHold.seconds}`,
    capture: scrolledIntoFeed,
  },
  {
    name: "for-you-lights-off",
    title: "For You, Lights off (house lights: bare truss at 15% in cold white)",
    path: `/?rig-at=${redHold.seconds}`,
    capture: lightsOff,
  },
  {
    name: "for-you-reduced-motion",
    title: "For You, reduce motion (Acid split's converge pose held still)",
    path: `/?rig-at=${acidHold.seconds}`,
    capture: (page) => lightsOn(page, true),
  },
];
