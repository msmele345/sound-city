import {
  clampToCeiling,
  contrastRatio,
  interpolateViaNeutral,
  isInAmberBand,
  linearSrgbToOklch,
  oklchCss,
  oklchToLinearSrgb,
  relativeLuminance,
  softClampKnee,
  softClampToCeiling,
} from "./color";
import { looks, type Oklch } from "./looks";

const white = oklchToLinearSrgb({ l: 1, c: 0, h: 0 });
const lookColors: Oklch[] = looks.flatMap((look) => [
  ...Object.values(look.room),
  ...Object.values(look.fixtures),
]);

describe("oklchToLinearSrgb", () => {
  it("maps white to linear 1,1,1 and black to 0,0,0", () => {
    expect(white.r).toBeCloseTo(1, 4);
    expect(white.g).toBeCloseTo(1, 4);
    expect(white.b).toBeCloseTo(1, 4);
    const black = oklchToLinearSrgb({ l: 0, c: 0, h: 0 });
    expect(black).toEqual({ r: 0, g: 0, b: 0 });
  });

  it("matches the known linear value of sRGB red", () => {
    // sRGB #ff0000 is oklch(0.62796 0.25768 29.234).
    const red = oklchToLinearSrgb({ l: 0.62796, c: 0.25768, h: 29.234 });
    expect(red.r).toBeCloseTo(1, 3);
    expect(red.g).toBeCloseTo(0, 3);
    expect(red.b).toBeCloseTo(0, 3);
  });

  it("round-trips through linearSrgbToOklch", () => {
    for (const color of lookColors) {
      const back = linearSrgbToOklch(oklchToLinearSrgb(color));
      expect(back.l).toBeCloseTo(color.l, 4);
      expect(back.c).toBeCloseTo(color.c, 4);
      expect(back.h).toBeCloseTo(color.h, 2);
    }
  });
});

describe("relativeLuminance and contrastRatio", () => {
  it("gives white 1 and black 0", () => {
    expect(relativeLuminance(white)).toBeCloseTo(1, 4);
    expect(relativeLuminance({ r: 0, g: 0, b: 0 })).toBe(0);
  });

  it("weights green most", () => {
    expect(relativeLuminance({ r: 1, g: 0, b: 0 })).toBeCloseTo(0.2126, 4);
    expect(relativeLuminance({ r: 0, g: 1, b: 0 })).toBeCloseTo(0.7152, 4);
    expect(relativeLuminance({ r: 0, g: 0, b: 1 })).toBeCloseTo(0.0722, 4);
  });

  it("reads 21:1 for white on black, whichever order, and 1:1 for equals", () => {
    expect(contrastRatio(1, 0)).toBeCloseTo(21, 6);
    expect(contrastRatio(0, 1)).toBeCloseTo(21, 6);
    expect(contrastRatio(0.3, 0.3)).toBe(1);
  });
});

function hueDistance(a: number, b: number) {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
}


const outOfRange = [
  { r: 4, g: 0.2, b: 0.1 },
  { r: 0.3, g: 6, b: 2 },
  { r: 9, g: 9, b: 9 },
];
const clampSamples = [
  ...lookColors.map(oklchToLinearSrgb),
  ...outOfRange,
  white,
];
const clampCeilings = [0.0083, 0.11, 0.231, 0.5, 1];

describe("clampToCeiling", () => {
  it("never leaves a color brighter than the ceiling", () => {
    for (const rgb of clampSamples) {
      for (const ceiling of clampCeilings) {
        const out = clampToCeiling(rgb, ceiling);
        expect(relativeLuminance(out)).toBeLessThanOrEqual(ceiling + 1e-9);
      }
    }
  });

  it("keeps the hue of a chromatic color", () => {
    for (const color of lookColors.filter((c) => c.c > 0.1)) {
      const rgb = oklchToLinearSrgb(color);
      for (const ceiling of [0.0083, 0.11]) {
        const out = linearSrgbToOklch(clampToCeiling(rgb, ceiling));
        expect(hueDistance(out.h, color.h)).toBeLessThan(0.5);
      }
    }
  });

  it("leaves a color already under the ceiling as it was", () => {
    const dim = { r: 0.01, g: 0.02, b: 0.005 };
    expect(clampToCeiling(dim, 0.5)).toEqual(dim);
  });

  it("lands exactly on the ceiling when it has to scale", () => {
    const out = clampToCeiling(white, 0.231);
    expect(relativeLuminance(out)).toBeCloseTo(0.231, 6);
  });

  it("leaves black alone at any ceiling", () => {
    expect(clampToCeiling({ r: 0, g: 0, b: 0 }, 0)).toEqual({ r: 0, g: 0, b: 0 });
  });
});

describe("softClampToCeiling", () => {
  it("leaves a color below the knee unchanged", () => {
    const ceiling = 0.2;
    const dim = { r: 0.05, g: 0.08, b: 0.04 };
    expect(relativeLuminance(dim)).toBeLessThan(ceiling * softClampKnee);

    expect(softClampToCeiling(dim, ceiling)).toEqual(dim);
  });

  it("never leaves a color brighter than the ceiling", () => {
    for (const rgb of clampSamples) {
      for (const ceiling of clampCeilings) {
        const out = softClampToCeiling(rgb, ceiling);
        expect(relativeLuminance(out)).toBeLessThanOrEqual(ceiling + 1e-12);
      }
    }
  });

  it("compresses smoothly above the knee instead of flat-topping at the ceiling", () => {
    const ceiling = 0.231;
    const atCeiling = { r: ceiling, g: ceiling, b: ceiling };
    const out = softClampToCeiling(atCeiling, ceiling);

    expect(relativeLuminance(out)).toBeGreaterThan(ceiling * softClampKnee);
    expect(relativeLuminance(out)).toBeLessThan(ceiling);
  });

  it("keeps the hue of a chromatic color", () => {
    for (const color of lookColors.filter((c) => c.c > 0.1)) {
      const rgb = oklchToLinearSrgb(color);
      for (const ceiling of [0.0083, 0.11, 0.231]) {
        const out = linearSrgbToOklch(softClampToCeiling(rgb, ceiling));
        expect(hueDistance(out.h, color.h)).toBeLessThan(0.5);
      }
    }
  });

  it("never gets darker as the input gets brighter", () => {
    const scales = Array.from({ length: 120 }, (_, i) => (i / 10) ** 2 * 0.02);
    for (const color of lookColors) {
      const base = oklchToLinearSrgb(color);
      for (const ceiling of [0.0083, 0.231]) {
        let previous = -1;
        for (const factor of scales) {
          const scaled = { r: base.r * factor, g: base.g * factor, b: base.b * factor };
          const out = relativeLuminance(softClampToCeiling(scaled, ceiling));
          expect(out).toBeGreaterThanOrEqual(previous - 1e-12);
          previous = out;
        }
      }
    }
  });

  it("has no jump or kink at the knee", () => {
    const epsilon = 1e-6;
    for (const ceiling of [0.0083, 0.11, 0.231]) {
      const knee = ceiling * softClampKnee;
      const below = relativeLuminance(
        softClampToCeiling({ r: knee - epsilon, g: knee - epsilon, b: knee - epsilon }, ceiling),
      );
      const at = relativeLuminance(
        softClampToCeiling({ r: knee, g: knee, b: knee }, ceiling),
      );
      const above = relativeLuminance(
        softClampToCeiling({ r: knee + epsilon, g: knee + epsilon, b: knee + epsilon }, ceiling),
      );

      expect(at).toBeCloseTo(knee, 10);
      expect(Math.abs(at - below)).toBeLessThan(epsilon * 1.1);
      expect(Math.abs(above - at)).toBeLessThan(epsilon * 1.1);
      // Left and right derivatives match at 1, so there is no corner at the knee.
      const leftSlope = (at - below) / epsilon;
      const rightSlope = (above - at) / epsilon;
      expect(rightSlope).toBeCloseTo(leftSlope, 3);
    }
  });

  it("clamps to black at a zero ceiling and leaves black alone", () => {
    expect(softClampToCeiling({ r: 0, g: 0, b: 0 }, 0)).toEqual({ r: 0, g: 0, b: 0 });
    expect(softClampToCeiling(white, 0)).toEqual({ r: 0, g: 0, b: 0 });
  });
});

describe("oklchCss", () => {
  it("writes a CSS oklch() value at the given alpha", () => {
    expect(oklchCss({ l: 0.6, c: 0.23, h: 27 }, 0.5)).toBe("oklch(0.6 0.23 27 / 0.5)");
  });
});

describe("isInAmberBand", () => {
  it("is true from hue 39° to 89° at chroma 0.03 or more: the signal hue, 64°, ±25°", () => {
    expect(isInAmberBand({ l: 0.7, c: 0.03, h: 39 })).toBe(true);
    expect(isInAmberBand({ l: 0.7, c: 0.15, h: 64 })).toBe(true);
    expect(isInAmberBand({ l: 0.7, c: 0.03, h: 89 })).toBe(true);
  });

  it("is false just outside the band, below its chroma, and for every look's red", () => {
    expect(isInAmberBand({ l: 0.7, c: 0.15, h: 38.9 })).toBe(false);
    expect(isInAmberBand({ l: 0.7, c: 0.15, h: 89.1 })).toBe(false);
    expect(isInAmberBand({ l: 0.7, c: 0.029, h: 64 })).toBe(false);
    expect(isInAmberBand({ l: 0.6, c: 0.23, h: 27 })).toBe(false);
  });

  it("reads hues past a full turn, or below zero, on the circle", () => {
    expect(isInAmberBand({ l: 0.7, c: 0.15, h: 64 + 360 })).toBe(true);
    expect(isInAmberBand({ l: 0.7, c: 0.15, h: 64 - 360 })).toBe(true);
  });
});

/** Straight line in OKLab between two OKLCH colors, the path the waypoint exists to avoid. */
function straightOklabLine(a: Oklch, b: Oklch, t: number): Oklch {
  const lab = ({ l, c, h }: Oklch) => ({
    l,
    a: c * Math.cos((h * Math.PI) / 180),
    b: c * Math.sin((h * Math.PI) / 180),
  });
  const from = lab(a);
  const to = lab(b);
  const mixed = {
    l: from.l + (to.l - from.l) * t,
    a: from.a + (to.a - from.a) * t,
    b: from.b + (to.b - from.b) * t,
  };
  const c = Math.hypot(mixed.a, mixed.b);
  const h = ((Math.atan2(mixed.b, mixed.a) * 180) / Math.PI + 360) % 360;
  return { l: mixed.l, c, h };
}

describe("interpolateViaNeutral", () => {
  const red: Oklch = { l: 0.6, c: 0.23, h: 27 };
  const violet: Oklch = { l: 0.55, c: 0.25, h: 300 };

  it("returns the endpoints exactly at t = 0 and t = 1, and clamps outside", () => {
    expect(interpolateViaNeutral(red, violet, 0)).toEqual(red);
    expect(interpolateViaNeutral(red, violet, 1)).toEqual(violet);
    expect(interpolateViaNeutral(red, violet, -3)).toEqual(red);
    expect(interpolateViaNeutral(red, violet, 7)).toEqual(violet);
  });

  it("passes through a neutral grey of mean lightness at t = 0.5", () => {
    const mid = interpolateViaNeutral(red, violet, 0.5);
    expect(mid.c).toBeLessThan(1e-6);
    expect(mid.l).toBeCloseTo((red.l + violet.l) / 2, 6);
  });

  it("keeps each end color's hue on its own leg wherever the chroma is visible", () => {
    const minVisibleChroma = 0.03;
    for (let s = 0; s <= 100; s += 1) {
      const t = s / 100;
      const color = interpolateViaNeutral(red, violet, t);
      if (color.c < minVisibleChroma) continue;
      expect(hueDistance(color.h, t < 0.5 ? red.h : violet.h), `t = ${t}`).toBeLessThan(0.01);
    }
  });

  it("fades chroma monotonically down to the waypoint and back up", () => {
    let previous = interpolateViaNeutral(red, violet, 0).c;
    for (let s = 1; s <= 50; s += 1) {
      const c = interpolateViaNeutral(red, violet, s / 100).c;
      expect(c).toBeLessThanOrEqual(previous + 1e-9);
      previous = c;
    }
    for (let s = 51; s <= 100; s += 1) {
      const c = interpolateViaNeutral(red, violet, s / 100).c;
      expect(c).toBeGreaterThanOrEqual(previous - 1e-9);
      previous = c;
    }
  });

  it("stays out of the amber band between every pair of consecutive looks, room haze and back wall", () => {
    for (let i = 0; i < looks.length; i += 1) {
      const from = looks[i]!;
      const to = looks[(i + 1) % looks.length]!;
      for (const surface of ["haze", "backWall"] as const) {
        for (let s = 0; s <= 100; s += 1) {
          const color = interpolateViaNeutral(from.room[surface], to.room[surface], s / 100);
          expect(
            isInAmberBand(color),
            `${from.name} -> ${to.name} ${surface} at ${s}/100 is oklch(${color.l} ${color.c} ${color.h})`,
          ).toBe(false);
        }
      }
    }
  });

  it("is needed: a single straight OKLab line from deep green to red enters the amber band", () => {
    const deepGreen: Oklch = { l: 0.45, c: 0.12, h: 150 };
    const red: Oklch = { l: 0.6, c: 0.23, h: 27 };
    const inBand = Array.from({ length: 101 }, (_, s) =>
      straightOklabLine(deepGreen, red, s / 100),
    ).filter(isInAmberBand);
    expect(inBand.length).toBeGreaterThan(0);
    const viaNeutral = Array.from({ length: 101 }, (_, s) =>
      interpolateViaNeutral(deepGreen, red, s / 100),
    ).filter(isInAmberBand);
    expect(viaNeutral).toEqual([]);
  });
});
