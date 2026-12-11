import type { Oklch } from "./looks";

/** A rig color as a CSS `oklch()` value at the given alpha. */
export function oklchCss({ l, c, h }: Oklch, alpha = 1) {
  return `oklch(${l} ${c} ${h} / ${alpha})`;
}
