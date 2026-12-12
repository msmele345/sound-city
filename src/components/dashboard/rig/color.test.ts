import {
  clampToCeiling,
  contrastRatio,
  linearSrgbToOklch,
  oklchCss,
  oklchToLinearSrgb,
  relativeLuminance,
} from "./color";
import { looks, type Oklch } from "./looks";

const white = oklchToLinearSrgb({ l: 1, c: 0, h: 0 });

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
    for (const look of looks) {
      for (const color of Object.values(look.colors)) {
        const back = linearSrgbToOklch(oklchToLinearSrgb(color));
        expect(back.l).toBeCloseTo(color.l, 4);
        expect(back.c).toBeCloseTo(color.c, 4);
        expect(back.h).toBeCloseTo(color.h, 2);
      }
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

describe("clampToCeiling", () => {
  const lookColors: Oklch[] = looks.flatMap((look) => Object.values(look.colors));
  const outOfRange = [
    { r: 4, g: 0.2, b: 0.1 },
    { r: 0.3, g: 6, b: 2 },
    { r: 9, g: 9, b: 9 },
  ];
  const samples = [
    ...lookColors.map(oklchToLinearSrgb),
    ...outOfRange,
    white,
  ];
  const ceilings = [0.0083, 0.11, 0.231, 0.5, 1];

  it("never leaves a color brighter than the ceiling", () => {
    for (const rgb of samples) {
      for (const ceiling of ceilings) {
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

describe("oklchCss", () => {
  it("writes a CSS oklch() value at the given alpha", () => {
    expect(oklchCss({ l: 0.6, c: 0.23, h: 27 }, 0.5)).toBe("oklch(0.6 0.23 27 / 0.5)");
  });
});
