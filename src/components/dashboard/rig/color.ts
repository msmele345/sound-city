import type { Oklch } from "./looks";

/** A rig color as a CSS `oklch()` value at the given alpha. */
export function oklchCss({ l, c, h }: Oklch, alpha = 1) {
  return `oklch(${l} ${c} ${h} / ${alpha})`;
}

/** Signal amber's hue (`--color-signal`; `ceilings.test.ts` keeps the token mirror honest). */
const signalHue = 64;
const amberHalfWidth = 25;
/** Below this chroma a color reads as grey, whatever its hue. */
const minVisibleChroma = 0.03;

/**
 * The amber exclusion: a hue within 25° of signal amber at a chroma that reads
 * as color. No rig color, crossfade sample, or on-screen pixel may be in it.
 */
export function isInAmberBand(color: Oklch) {
  const hue = ((color.h % 360) + 360) % 360;
  return (
    hue >= signalHue - amberHalfWidth &&
    hue <= signalHue + amberHalfWidth &&
    color.c >= minVisibleChroma
  );
}

/**
 * Blend two OKLCH colors through a neutral waypoint: a straight OKLab line from
 * `a` to a grey of mean lightness, then a straight line on to `b`. A straight
 * line toward the neutral axis shrinks chroma and keeps hue, so each leg holds
 * its end color's hue and the path can't cross the amber band that a single
 * straight line between, say, deep green and red does.
 */
export function interpolateViaNeutral(a: Oklch, b: Oklch, t: number): Oklch {
  const clamped = Math.min(1, Math.max(0, t));
  if (clamped === 0) return a;
  if (clamped === 1) return b;
  const waypointL = (a.l + b.l) / 2;
  if (clamped <= 0.5) {
    const u = 2 * clamped;
    return { l: a.l + (waypointL - a.l) * u, c: a.c * (1 - u), h: a.h };
  }
  const u = 2 * clamped - 1;
  return { l: waypointL + (b.l - waypointL) * u, c: b.c * u, h: b.h };
}

/** Linear-light sRGB, 0..1 in gamut (components may leave the range for out-of-gamut or over-bright light). */
export type LinearRgb = { r: number; g: number; b: number };

/** OKLCH to linear sRGB with the standard OKLab matrices. Not clipped to gamut. */
export function oklchToLinearSrgb({ l, c, h }: Oklch): LinearRgb {
  const hue = (h * Math.PI) / 180;
  const a = c * Math.cos(hue);
  const b = c * Math.sin(hue);
  const l3 = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m3 = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s3 = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return {
    r: 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    g: -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    b: -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
  };
}

/** The inverse of `oklchToLinearSrgb`. Hue is 0 for greys. */
export function linearSrgbToOklch({ r, g, b }: LinearRgb): Oklch {
  const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const l = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const bb = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
  const c = Math.hypot(a, bb);
  const h = c < 1e-9 ? 0 : ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360;
  return { l, c, h };
}

/** Clip each channel into the sRGB gamut, the way the screen shows an out-of-gamut color. */
export function clipToSrgb({ r, g, b }: LinearRgb): LinearRgb {
  const clip = (channel: number) => Math.min(1, Math.max(0, channel));
  return { r: clip(r), g: clip(g), b: clip(b) };
}

/** WCAG relative luminance of linear-light sRGB. */
export function relativeLuminance({ r, g, b }: LinearRgb) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two relative luminances, in either order. */
export function contrastRatio(a: number, b: number) {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Clip negative channels to 0: emitted light is never negative. */
export function nonNegativeLinear(color: Oklch): LinearRgb {
  const { r, g, b } = oklchToLinearSrgb(color);
  return { r: Math.max(r, 0), g: Math.max(g, 0), b: Math.max(b, 0) };
}

/**
 * Scale an OKLCH color's non-negative linear light to an exact target relative
 * luminance so dimmer hues (Cold's deep blue) match brighter ones on the floor.
 */
export function scaleToLuminance(color: Oklch, targetLuminance: number): LinearRgb {
  if (targetLuminance <= 0) return { r: 0, g: 0, b: 0 };
  const rgb = nonNegativeLinear(color);
  const lum = relativeLuminance(rgb);
  if (lum <= 1e-9) return { r: 0, g: 0, b: 0 };
  const scale = targetLuminance / lum;
  return { r: rgb.r * scale, g: rgb.g * scale, b: rgb.b * scale };
}

/**
 * Scale linear light uniformly so its luminance is at or under the ceiling.
 * A uniform scale in linear light scales OKLab's L, a and b together, so the
 * hue holds. Light already under the ceiling is returned unchanged.
 */
export function clampToCeiling(rgb: LinearRgb, ceiling: number): LinearRgb {
  const luminance = relativeLuminance(rgb);
  if (luminance <= ceiling) return rgb;
  const scale = ceiling / luminance;
  return { r: rgb.r * scale, g: rgb.g * scale, b: rgb.b * scale };
}

/** Fraction of a ceiling where soft clamping starts compressing light. */
export const softClampKnee = 0.7;

/**
 * Compress linear light smoothly toward a luminance ceiling. Below the knee
 * (`softClampKnee * ceiling`), the color is returned unchanged; above it,
 * luminance eases toward the ceiling without exceeding it, scaling uniformly
 * so hue holds.
 */
export function softClampToCeiling(rgb: LinearRgb, ceiling: number): LinearRgb {
  if (ceiling <= 0) return { r: 0, g: 0, b: 0 };
  const luminance = relativeLuminance(rgb);
  const knee = ceiling * softClampKnee;
  if (luminance <= knee) return rgb;
  const headroom = ceiling - knee;
  const excess = luminance - knee;
  const target = Math.min(ceiling, knee + (headroom * excess) / (excess + headroom));
  const scale = target / luminance;
  return { r: rgb.r * scale, g: rgb.g * scale, b: rgb.b * scale };
}
