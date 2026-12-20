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

/** The beams a layer paints: each `oklch()` at the beam alpha (0.3 at full level), as { l, c, h }. */
function paintedBeams(markup: string) {
  const beams = [...markup.matchAll(/oklch\(([\d.]+) ([\d.]+) ([\d.]+) \/ 0\.3\)/g)].map((m) => ({
    l: Number(m[1]),
    c: Number(m[2]),
    h: Number(m[3]),
  }));
  const distinct = new Map(beams.map((beam) => [`${beam.l} ${beam.c} ${beam.h}`, beam]));
  return [...distinct.values()];
}

const luminanceOfPainted = (color: Oklch) => relativeLuminance(clipToSrgb(oklchToLinearSrgb(color)));

describe("CSS still beams", () => {
  const stillMarkup = (n: number) =>
    renderToStaticMarkup(createElement(StillRig, { state: rigStateAt(n * 180_000 + 90_000, "still") }));
  const greenIndex = looks.findIndex((look) => look.id === "green-rig");

  it("paints Green rig's green beams and a balanced cold-white fan over them", () => {
    const beams = paintedBeams(stillMarkup(greenIndex));
    const white = beams.filter((beam) => beam.c < 0.03);
    const green = beams.filter((beam) => beam.c > 0.1);
    expect(beams).toHaveLength(2);
    expect(white).toHaveLength(1);
    expect(green).toHaveLength(1);
    expect(Math.round(green[0]!.h)).toBe(150);
    // Balanced like every painted beam: the same luminance peak as the green.
    expect(luminanceOfPainted(white[0]!)).toBeGreaterThan(0.1);
    expect(luminanceOfPainted(white[0]!)).toBeLessThanOrEqual(0.22 + 1e-3);
    expect(luminanceOfPainted(white[0]!)).toBeCloseTo(luminanceOfPainted(green[0]!), 1);
  });

  it("paints a single beam color for every look whose rows match, as before", () => {
    for (const [n, look] of looks.entries()) {
      if (look.secondRowBeams) continue;
      expect(paintedBeams(stillMarkup(n)), look.name).toHaveLength(1);
    }
  });
});
