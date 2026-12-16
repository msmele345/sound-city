/**
 * The pure half of the gutter sweep (`rig-gutter.ts`): which program times it
 * pins around each look's converge, and what a sweep of gutter means adds up to.
 *
 * The gutter battens chase on an 8-bar table that bottoms out at bar 62 and
 * peaks at bars 66 and 67, so the gutter swings with the chase whatever the
 * beams do. The guard compares bars 62 to 74 against the range the gutter
 * covers in the 8 bars before (bars 54 to 62), one full chase.
 */
import { looks, type LookId } from "../../src/components/dashboard/rig/looks";
import { barSeconds, lookWindowSeconds } from "./rig-ceilings-plan";
import { reversalPairs } from "./rig-cycle-plan";

/** One chase before the converge, for reference, then the converge's gather and its peak, every quarter bar. */
export const sweepFromBar = 54;
export const checkFromBar = 62;
export const sweepToBar = 74;
const stepBars = 0.25;

export type GutterPin = { look: LookId; bar: number; seconds: number };

export function gutterPins(only?: readonly LookId[]): GutterPin[] {
  const count = Math.round((sweepToBar - sweepFromBar) / stepBars) + 1;
  return looks.flatMap((look, n) =>
    only && !only.includes(look.id)
      ? []
      : Array.from({ length: count }, (_, k) => {
          const bar = sweepFromBar + k * stepBars;
          return { look: look.id, bar, seconds: n * lookWindowSeconds + bar * barSeconds };
        }),
  );
}

export type GutterSeries = {
  look: LookId;
  width: number;
  /** Mean gutter luminance at each pinned bar, in bar order. */
  samples: readonly { bar: number; gutter: number }[];
};

/** The gutter holds within this share under the reference range's low and over its high. */
export const bandShare = 0.3;

const signedPercent = (share: number) => `${share > 0 ? "+" : ""}${(share * 100).toFixed(0)}%`;

/** Every way one look's sweep at one width breaks the gutter guard, as readable lines. */
export function gutterVerdict({ look, width, samples }: GutterSeries): string[] {
  const failures: string[] = [];
  const where = `${look} at ${width}px`;
  const reference = samples.filter((sample) => sample.bar <= checkFromBar).map((sample) => sample.gutter);
  const checked = samples.filter((sample) => sample.bar >= checkFromBar);
  const low = Math.min(...reference);
  const high = Math.max(...reference);
  const range = `in bars ${sweepFromBar} to ${checkFromBar}`;
  for (const { bar, gutter } of checked) {
    if (gutter < (1 - bandShare) * low) {
      failures.push(`${where}: gutter ${gutter.toFixed(5)} at bar ${bar.toFixed(2)} is ${signedPercent((gutter - low) / low)} of the lowest it reached ${range} (${low.toFixed(5)})`);
    } else if (gutter > (1 + bandShare) * high) {
      failures.push(`${where}: gutter ${gutter.toFixed(5)} at bar ${bar.toFixed(2)} is ${signedPercent((gutter - high) / high)} of the highest it reached ${range} (${high.toFixed(5)})`);
    }
  }

  const peak = Math.max(...checked.map((sample) => sample.gutter));
  if (peak <= 0) return failures;
  // Each change is stamped with the bar it arrives at, and the reversal guard is the live cycle check's.
  const changes = checked.slice(1).map((sample, i) => ({
    bar: sample.bar,
    seconds: sample.bar * barSeconds,
    share: (sample.gutter - checked[i]!.gutter) / peak,
  }));
  for (const [first, second] of reversalPairs(changes)) {
    failures.push(
      `${where}: gutter reverses (${signedPercent(first.share)} then ${signedPercent(second.share)} of its peak inside 1 s) from bar ${first.bar.toFixed(2)}`,
    );
  }
  return failures;
}
