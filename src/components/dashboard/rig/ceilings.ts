import { clipToSrgb, nonNegativeLinear, oklchToLinearSrgb, relativeLuminance } from "./color";
import type { Oklch } from "./looks";

/**
 * A mirror of the theme tokens the zone ceilings protect. `ceilings.test.ts`
 * parses `src/app/globals.css` and fails when this drifts from it.
 */
export const themeTokens = {
  bg: { l: 0.145, c: 0.006, h: 250 },
  "bg-deep": { l: 0.115, c: 0.006, h: 250 },
  ink: { l: 0.955, c: 0.004, h: 250 },
  "ink-dim": { l: 0.68, c: 0.006, h: 250 },
  "ink-faint": { l: 0.6, c: 0.007, h: 250 },
  signal: { l: 0.79, c: 0.165, h: 64 },
} as const satisfies Record<string, Oklch>;

export type ThemeTokenName = keyof typeof themeTokens;

/** Each ceiling keeps 10% of the limit in hand. */
const margin = 0.9;

/**
 * The brightest background luminance behind a token that still gives it the
 * contrast `target` (WCAG: (Yt + 0.05) / (Yb + 0.05) >= target). The token is
 * measured as the screen shows it: signal amber is past the sRGB gamut, and
 * the screen clips it.
 */
function backgroundLimit(token: ThemeTokenName, target: number) {
  const luminance = relativeLuminance(
    clipToSrgb(oklchToLinearSrgb(themeTokens[token])),
  );
  return (luminance + 0.05) / target - 0.05;
}

/**
 * Relative luminance the composite background may reach in each zone. The open
 * zones (the fly space and the gutters) have no ceiling.
 */
export const zoneCeilings = {
  /** Faint text at 4.5:1. Dim, body text and signal pass with more room. */
  floor: margin * backgroundLimit("ink-faint", 4.5),
  /** The wordmark's display text at 3:1. */
  wordmark: margin * backgroundLimit("ink", 3),
  /** The signal hazard stripe, non-text, at 3:1. */
  stripe: margin * backgroundLimit("signal", 3),
} as const;

/**
 * The shader aims under the ceiling by this factor, so 8-bit quantization and
 * the 3.5% grain overlay still land the composite at or under it.
 */
export const renderHeadroom = 0.85;

/** Maximum additive light luminance the floor can carry over `--color-bg` within render headroom. */
export const floorLightBudget = Math.max(
  0,
  zoneCeilings.floor * renderHeadroom - relativeLuminance(nonNegativeLinear(themeTokens.bg)),
);
