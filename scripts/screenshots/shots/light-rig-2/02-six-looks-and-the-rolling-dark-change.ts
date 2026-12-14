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

async function flushFrames(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        requestAnimationFrame(() => requestAnimationFrame(() => done()));
      }),
  );
}

/** Shots at one width share a page, so Lights may be off from an earlier run. */
async function lightsOn(page: Page, reducedMotion = false) {
  await page.emulateMedia({
    reducedMotion: reducedMotion ? "reduce" : "no-preference",
  });
  await page.waitForLoadState("networkidle");
  await page.waitForSelector('[data-rig]:not([data-rig="pending"])', {
    state: "attached",
  });
  const off = page.getByRole("button", { name: "Lights", pressed: false });
  if (await off.count()) await off.click();
  await page.mouse.move(0, 0);
  if (!reducedMotion) await page.waitForTimeout(arrivalFadeMs);
  await flushFrames(page);
  return undefined;
}

const holdShots: Shot[] = rigPins
  .filter((pin) => pin.kind === "hold")
  .map((pin) => ({
    name: `for-you-${pin.look}`,
    title: `For You, ${pin.label} at mid-hold`,
    path: `/?rig-at=${pin.seconds}`,
    capture: (page) => lightsOn(page),
  }));

const changePins = rigPins.filter((pin) => pin.kind === "change");
const redToCyan = changePins.find((pin) => pin.from === "red-room")!;
const greenToAcid = changePins.find((pin) => pin.from === "green-rig")!;
const cyanToViolet = changePins.find((pin) => pin.from === "cyan-cut")!;

export const shots: readonly Shot[] = [
  ...holdShots,
  {
    name: "for-you-roll-red-cyan",
    title: `For You, mid rolling dark change (${redToCyan.label})`,
    path: `/?rig-at=${redToCyan.seconds}`,
    capture: (page) => lightsOn(page),
  },
  {
    name: "for-you-roll-green-acid",
    title: `For You, mid rolling dark change (${greenToAcid.label})`,
    path: `/?rig-at=${greenToAcid.seconds}`,
    capture: (page) => lightsOn(page),
  },
  {
    name: "for-you-reduced-motion-in-change",
    title: "For You, reduce motion pinned inside a change (look holds)",
    path: `/?rig-at=${cyanToViolet.seconds}`,
    capture: (page) => lightsOn(page, true),
  },
];
