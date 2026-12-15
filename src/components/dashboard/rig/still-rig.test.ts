import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { themeTokens, zoneCeilings } from "./ceilings";
import { clipToSrgb, oklchToLinearSrgb, relativeLuminance } from "./color";
import { looks, type Oklch } from "./looks";
import { rigStateAt } from "./program";
import { StillRig, floorTintColor } from "./still-rig";

const bgLuminance = relativeLuminance(clipToSrgb(oklchToLinearSrgb(themeTokens.bg)));
const floorMidpoint = bgLuminance + 0.5 * (zoneCeilings.floor - bgLuminance);

describe("CSS still floor tint", () => {
  it("stays under the floor ceiling and reaches at least halfway from --color-bg for every look", () => {
    for (const look of looks) {
      const tint = floorTintColor(look.room.haze, 1);
      expect(tint, look.name).not.toBeNull();
      const lum = relativeLuminance(clipToSrgb(oklchToLinearSrgb(tint!)));
      expect(lum, look.name).toBeLessThanOrEqual(zoneCeilings.floor);
      expect(lum, look.name).toBeGreaterThanOrEqual(floorMidpoint);
    }
  });

  it("never drops darker than --color-bg at any haze density", () => {
    for (const density of [0.1, 0.5, 1]) {
      const tint = floorTintColor(looks[0]!.room.haze, density)!;
      const lum = relativeLuminance(clipToSrgb(oklchToLinearSrgb(tint)));
      expect(lum).toBeGreaterThanOrEqual(bgLuminance);
      expect(lum).toBeLessThanOrEqual(zoneCeilings.floor);
    }
  });

  it("returns null when haze is off, as in house lights", () => {
    expect(floorTintColor(looks[0]!.room.haze, 0)).toBeNull();
  });
});

/** Every `oklch()` color a rendered layer paints, as "l c h" with the alpha dropped. */
function paintedColors(markup: string) {
  return [...markup.matchAll(/oklch\(([\d.]+ [\d.]+ [\d.]+) \/ [\d.]+\)/g)].map((m) => m[1]!);
}

const asPainted = ({ l, c, h }: Oklch) => `${l} ${c} ${h}`;

describe("CSS still look colors", () => {
  it("paints each look's haze and its back wall radial gradient, mid-hold", () => {
    for (const [n, look] of looks.entries()) {
      const state = rigStateAt(n * 180_000 + 90_000, "still");
      const markup = renderToStaticMarkup(createElement(StillRig, { state }));
      const painted = paintedColors(markup);

      expect(painted, `${look.name} haze`).toContain(asPainted(look.room.haze));
      expect(painted, `${look.name} back wall`).toContain(asPainted(look.room.backWall));

      const radialGradients = markup.match(/radial-gradient\([^)]*\)/g) ?? [];
      const inRadial = (color: Oklch) =>
        radialGradients.some((gradient) => gradient.includes(`oklch(${asPainted(color)} /`));
      expect(inRadial(look.room.backWall), `${look.name} back wall gradient`).toBe(true);
      expect(inRadial(look.room.haze), `${look.name} haze gradient`).toBe(true);
    }
  });
});

describe("CSS still battens", () => {
  it("paints the gutter walls in each look's batten color, lit in the resting room and off in house lights", () => {
    for (const [n, look] of looks.entries()) {
      const lit = renderToStaticMarkup(
        createElement(StillRig, { state: rigStateAt(n * 180_000 + 90_000, "still") }),
      );
      const house = renderToStaticMarkup(
        createElement(StillRig, { state: rigStateAt(n * 180_000 + 90_000, "house") }),
      );
      const battenColor = `oklch(${asPainted(look.fixtures.battens)} / `;
      const alphas = (markup: string) =>
        [...markup.matchAll(new RegExp(`${battenColor.replace(/[().]/g, "\\$&")}([\\d.]+)\\)`, "g"))].map(
          (m) => Number(m[1]),
        );

      expect(Math.max(...alphas(lit)), `${look.name} lit`).toBeGreaterThan(0.5);
      expect(Math.max(0, ...alphas(house)), `${look.name} house`).toBe(0);
    }
  });
});
