import { readFile } from "node:fs/promises";
import path from "node:path";

import {
  clipToSrgb,
  contrastRatio,
  oklchToLinearSrgb,
  relativeLuminance,
} from "./color";
import {
  renderHeadroom,
  themeTokens,
  zoneCeilings,
  type ThemeTokenName,
} from "./ceilings";

const globalsCssPath = path.resolve(process.cwd(), "src/app/globals.css");

async function parseThemeTokens() {
  const source = await readFile(globalsCssPath, "utf8");
  const tokens = new Map<string, { l: number; c: number; h: number }>();
  for (const match of source.matchAll(
    /--color-([\w-]+):\s*oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)\s*;/g,
  )) {
    tokens.set(match[1]!, {
      l: Number(match[2]),
      c: Number(match[3]),
      h: Number(match[4]),
    });
  }
  return tokens;
}

/** A token's luminance as the screen shows it: clipped to the sRGB gamut. */
const luminance = (name: ThemeTokenName) =>
  relativeLuminance(clipToSrgb(oklchToLinearSrgb(themeTokens[name])));

/** The brightest background that still gives `token` the contrast `target`. */
const limit = (name: ThemeTokenName, target: number) =>
  (luminance(name) + 0.05) / target - 0.05;

describe("theme token mirror", () => {
  it("matches the OKLCH values in globals.css", async () => {
    const parsed = await parseThemeTokens();
    for (const [name, value] of Object.entries(themeTokens)) {
      expect(parsed.get(name), `--color-${name} in globals.css`).toEqual(value);
    }
  });
});

describe("zone ceilings", () => {
  it("are 0.0083 for the floor, 0.231 for the wordmark and 0.110 for the stripe", () => {
    expect(zoneCeilings.floor).toBeCloseTo(0.0083, 3);
    expect(zoneCeilings.wordmark).toBeCloseTo(0.231, 3);
    expect(zoneCeilings.stripe).toBeCloseTo(0.11, 3);
  });

  it("measure the signal amber as the screen shows it, clipped to sRGB", () => {
    // oklch(0.79 0.165 64) has a red channel past 1, which the screen clips.
    expect(oklchToLinearSrgb(themeTokens.signal).r).toBeGreaterThan(1);
    expect(luminance("signal")).toBeCloseTo(0.4672, 4);
  });

  it("are exactly 90% of the limit each protects", () => {
    expect(zoneCeilings.floor).toBeCloseTo(0.9 * limit("ink-faint", 4.5), 10);
    expect(zoneCeilings.wordmark).toBeCloseTo(0.9 * limit("ink", 3), 10);
    expect(zoneCeilings.stripe).toBeCloseTo(0.9 * limit("signal", 3), 10);
  });

  it("keep faint, dim and body text and the signal accent at 4.5:1 on the floor", () => {
    for (const name of ["ink-faint", "ink-dim", "ink", "signal"] as const) {
      expect(
        contrastRatio(luminance(name), zoneCeilings.floor),
        name,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keep the wordmark at 3:1 behind it", () => {
    expect(
      contrastRatio(luminance("ink"), zoneCeilings.wordmark),
    ).toBeGreaterThanOrEqual(3);
  });

  it("keep the signal stripe at 3:1 behind it", () => {
    expect(
      contrastRatio(luminance("signal"), zoneCeilings.stripe),
    ).toBeGreaterThanOrEqual(3);
  });

  it("leave the render headroom under 1 so quantization and grain still land under the ceiling", () => {
    expect(renderHeadroom).toBeGreaterThan(0);
    expect(renderHeadroom).toBeLessThan(1);
  });
});
