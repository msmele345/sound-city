import type { Page } from "playwright";

import type { Shot, Viewport } from "../../plan";
import { barSeconds, lookWindowSeconds, rigPins } from "../../rig-ceilings-plan";

/** Light Rig 3 checks three widths: desktop (1440), lg boundary (1024), and phone (375). */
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
async function lightsOn(page: Page) {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.waitForLoadState("networkidle");
  await page.waitForSelector('[data-rig]:not([data-rig="pending"])', {
    state: "attached",
  });
  const off = page.getByRole("button", { name: "Lights", pressed: false });
  if (await off.count()) await off.click();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(arrivalFadeMs);
  await flushFrames(page);
  return undefined;
}

/** Each look's mid-hold pin, by look id. */
const holds = new Map(
  rigPins.flatMap((pin) => (pin.kind === "hold" ? [[pin.look, pin] as const] : [])),
);

function hold(look: string) {
  const pin = holds.get(look as never);
  if (!pin) throw new Error(`No hold pin for ${look}`);
  return pin;
}

/** Program seconds at the start of bar `bar` of a look's window (its hold pin is mid-window). */
function atBar(look: string, bar: number) {
  return hold(look).seconds - lookWindowSeconds / 2 + bar * barSeconds;
}

/** All six looks pinned at bar 8: 12 hero heads lit (6 on phones) and the raised lens floor. */
export const shots: readonly Shot[] = [
  "red-room",
  "cyan-cut",
  "violet-haze",
  "green-rig",
  "acid-split",
  "cold",
].map((look) => ({
  name: `for-you-${look}-bar-8`,
  title: `For You, ${hold(look).label} bar 8`,
  path: `/?rig-at=${atBar(look, 8)}`,
  capture: (page) => lightsOn(page),
}));
