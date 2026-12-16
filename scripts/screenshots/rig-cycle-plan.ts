/**
 * The pure half of the live cycle check (`rig-cycle.ts`): what one screenshot
 * of the room shows, where a wall-clock time falls in the broadcast program,
 * and what a whole run of samples adds up to.
 */
import { zoneCeilings } from "../../src/components/dashboard/rig/ceilings";
import { isInAmberBand, linearSrgbToOklch, relativeLuminance } from "../../src/components/dashboard/rig/color";
import { looks, type LookId, type Oklch } from "../../src/components/dashboard/rig/looks";
import {
  barSeconds,
  linearRgbAt,
  lookWindowSeconds,
  type Image,
  type Rect,
  type ZoneRects,
} from "./rig-ceilings-plan";

export type Zone = "fly" | "gutter" | "floor";
const allZones: readonly Zone[] = ["fly", "gutter", "floor"];

export type FrameReading = {
  /** Mean WCAG relative luminance in each zone. */
  mean: Record<Zone, number>;
  /** The floor's brightest pixel, outside the wordmark and stripe, which have their own ceilings. */
  floorPeak: number;
  amberPixels: number;
  /** The most saturated pixel in the amber band, if any. */
  worstAmber: { x: number; y: number; color: Oklch } | null;
};

const inside = (rect: Rect | null, x: number, y: number) =>
  rect !== null && x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom;

/** Reads one screenshot taken with the interface hidden, every `stride`th pixel each way. */
export function readFrame(image: Image, zones: ZoneRects, stride = 2): FrameReading {
  const sums: Record<Zone, number> = { fly: 0, gutter: 0, floor: 0 };
  const counts: Record<Zone, number> = { fly: 0, gutter: 0, floor: 0 };
  let floorPeak = 0;
  let amberPixels = 0;
  let worstAmber: FrameReading["worstAmber"] = null;

  for (let y = 0; y < image.height; y += stride) {
    for (let x = 0; x < image.width; x += stride) {
      const rgb = linearRgbAt(image, x, y);
      const luminance = relativeLuminance(rgb);
      const cx = x + 0.5;
      const cy = y + 0.5;
      const zone: Zone = cy < zones.flyBottom ? "fly" : inside(zones.column, cx, cy) ? "floor" : "gutter";
      sums[zone] += luminance;
      counts[zone] += 1;
      if (zone === "floor" && !inside(zones.wordmark, cx, cy) && !inside(zones.stripe, cx, cy)) {
        floorPeak = Math.max(floorPeak, luminance);
      }
      const color = linearSrgbToOklch(rgb);
      if (isInAmberBand(color)) {
        amberPixels += 1;
        if (!worstAmber || color.c > worstAmber.color.c) worstAmber = { x, y, color };
      }
    }
  }

  const mean = Object.fromEntries(
    allZones.map((zone) => [zone, counts[zone] ? sums[zone] / counts[zone] : 0]),
  ) as Record<Zone, number>;
  return { mean, floorPeak, amberPixels, worstAmber };
}

export type ProgramMoment = { seconds: number; look: LookId; lookName: string; bar: number };

const cycleSeconds = looks.length * lookWindowSeconds;

/** Where a wall-clock time falls in the broadcast program, as `program.ts` keeps it. */
export function programMoment(epochMs: number): ProgramMoment {
  const seconds = (epochMs / 1000) % cycleSeconds;
  const look = looks[Math.floor(seconds / lookWindowSeconds)]!;
  return {
    seconds,
    look: look.id,
    lookName: look.name,
    bar: (seconds % lookWindowSeconds) / barSeconds,
  };
}

export type CycleSample = { epochMs: number; reading: FrameReading };

/** A rise and a fall (in either order), each at least 10% of the zone's peak, inside 1 s. */
export type Reversal = {
  zone: Zone;
  at: ProgramMoment;
  /** The two opposing changes, as signed shares of the zone's peak. */
  changes: [number, number];
};

export type CycleSummary = {
  samples: number;
  durationSeconds: number;
  looksSeen: LookId[];
  zones: Record<Zone, { peak: number; maxChangePerSecond: number }>;
  floorPeak: { luminance: number; at: ProgramMoment };
  amber: {
    frames: number;
    worst: ({ pixels: number; at: ProgramMoment } & NonNullable<FrameReading["worstAmber"]>) | null;
  };
  reversals: Reversal[];
};

/** The round-one flash guard, read off sampled zone means: opposing changes of at least this share of peak inside `reversalWindowSeconds`. */
const reversalShare = 0.1;
const reversalWindowSeconds = 1;

/** One change between consecutive samples: when it arrives, in seconds, and its size as a signed share of the zone's peak. */
export type MeanChange = { seconds: number; share: number };

/**
 * Pairs of opposing changes, each at least 10% of peak, inside 1 s: the first
 * pair of each event. Pairs that start before an event's last change belong
 * to that event.
 */
export function reversalPairs<T extends MeanChange>(changes: readonly T[]): [T, T][] {
  const found: [T, T][] = [];
  let eventEnd = -Infinity;
  for (let i = 0; i < changes.length; i += 1) {
    const first = changes[i]!;
    if (Math.abs(first.share) < reversalShare) continue;
    for (let j = i + 1; j < changes.length; j += 1) {
      const second = changes[j]!;
      if (second.seconds - first.seconds > reversalWindowSeconds) break;
      if (Math.abs(second.share) < reversalShare || Math.sign(second.share) === Math.sign(first.share)) continue;
      if (first.seconds > eventEnd) found.push([first, second]);
      eventEnd = Math.max(eventEnd, second.seconds);
    }
  }
  return found;
}

function reversalsIn(zone: Zone, samples: readonly CycleSample[], peak: number): Reversal[] {
  if (peak === 0) return [];
  const changes = samples.slice(1).map((sample, i) => ({
    seconds: sample.epochMs / 1000,
    epochMs: sample.epochMs,
    share: (sample.reading.mean[zone] - samples[i]!.reading.mean[zone]) / peak,
  }));
  return reversalPairs(changes).map(([first, second]) => ({
    zone,
    at: programMoment(first.epochMs),
    changes: [first.share, second.share],
  }));
}

export function summarizeCycle(samples: readonly CycleSample[]): CycleSummary {
  const first = samples[0]!;
  const zones = Object.fromEntries(
    allZones.map((zone) => {
      const peak = Math.max(...samples.map((sample) => sample.reading.mean[zone]));
      let maxChangePerSecond = 0;
      for (let i = 1; i < samples.length && peak > 0; i += 1) {
        const seconds = (samples[i]!.epochMs - samples[i - 1]!.epochMs) / 1000;
        const change = Math.abs(samples[i]!.reading.mean[zone] - samples[i - 1]!.reading.mean[zone]) / peak;
        maxChangePerSecond = Math.max(maxChangePerSecond, change / seconds);
      }
      return [zone, { peak, maxChangePerSecond }];
    }),
  ) as CycleSummary["zones"];

  let floorPeak = { luminance: -1, at: programMoment(first.epochMs) };
  let amberFrames = 0;
  let worst: CycleSummary["amber"]["worst"] = null;
  for (const { epochMs, reading } of samples) {
    if (reading.floorPeak > floorPeak.luminance) {
      floorPeak = { luminance: reading.floorPeak, at: programMoment(epochMs) };
    }
    if (reading.amberPixels > 0) amberFrames += 1;
    if (reading.worstAmber && (!worst || reading.worstAmber.color.c > worst.color.c)) {
      worst = { ...reading.worstAmber, pixels: reading.amberPixels, at: programMoment(epochMs) };
    }
  }

  return {
    samples: samples.length,
    durationSeconds: (samples.at(-1)!.epochMs - first.epochMs) / 1000,
    looksSeen: [...new Set(samples.map((sample) => programMoment(sample.epochMs).look))],
    zones,
    floorPeak,
    amber: { frames: amberFrames, worst },
    reversals: allZones.flatMap((zone) => reversalsIn(zone, samples, zones[zone].peak)),
  };
}

export const describeMoment = (at: ProgramMoment) => `${at.lookName} bar ${at.bar.toFixed(1)}`;

/**
 * Amber anywhere, the floor over its ceiling, or the floor reversing (a flicker
 * behind the content) fail. A reversal in the fly space or the gutters only
 * warns: a beam sweeping through a zone moves its mean the same way a fixture
 * flashing would, and the program's per-fixture flash guard already rules the
 * flash out. The warning says when, so a person can look.
 */
export function cycleVerdict(summary: CycleSummary) {
  const failures: string[] = [];
  const warnings: string[] = [];
  const { amber, floorPeak } = summary;
  if (amber.worst) {
    failures.push(
      `Amber in ${amber.frames} frames: worst ${amber.worst.pixels} px at (${amber.worst.x}, ${amber.worst.y}), hue ${amber.worst.color.h.toFixed(0)}°, chroma ${amber.worst.color.c.toFixed(3)}, ${describeMoment(amber.worst.at)}`,
    );
  }
  if (floorPeak.luminance > zoneCeilings.floor) {
    failures.push(
      `Floor's brightest pixel ${floorPeak.luminance.toFixed(5)} passes its ${zoneCeilings.floor.toFixed(5)} ceiling at ${describeMoment(floorPeak.at)}`,
    );
  }
  for (const reversal of summary.reversals) {
    const shares = reversal.changes.map((share) => `${share > 0 ? "+" : ""}${(share * 100).toFixed(0)}%`).join(" then ");
    const line = `${reversal.zone} reverses (${shares} of its peak inside 1 s) at ${describeMoment(reversal.at)}`;
    (reversal.zone === "floor" ? failures : warnings).push(line);
  }
  return { failures, warnings };
}
