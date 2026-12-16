import { zoneCeilings } from "../../src/components/dashboard/rig/ceilings";
import type { Image, ZoneRects } from "./rig-ceilings-plan";
import {
  cycleVerdict,
  programMoment,
  readFrame,
  summarizeCycle,
  type CycleSample,
  type FrameReading,
} from "./rig-cycle-plan";

type Rgb = [number, number, number];

/** A 40×40 frame: fly space above y = 10, a column from x = 10 to 30 below it, gutters either side. */
const zones: ZoneRects = {
  viewport: { width: 40, height: 40 },
  column: { left: 10, top: 0, right: 30, bottom: 40 },
  flyBottom: 10,
  wordmark: { left: 12, top: 12, right: 20, bottom: 16 },
  stripe: null,
};

function frame(paint: (x: number, y: number) => Rgb): Image {
  const pixels = new Uint8Array(40 * 40 * 4);
  for (let y = 0; y < 40; y += 1) {
    for (let x = 0; x < 40; x += 1) {
      pixels.set([...paint(x, y), 255], (y * 40 + x) * 4);
    }
  }
  return { width: 40, height: 40, pixels };
}

const inWordmark = (x: number, y: number) => x >= 12 && x < 20 && y >= 12 && y < 16;
const inGutter = (x: number, y: number) => y >= 10 && (x < 10 || x >= 30);

describe("readFrame", () => {
  it("averages luminance in the fly space, the gutters, and the floor separately", () => {
    const image = frame((x, y) => (y < 10 ? [255, 255, 255] : inGutter(x, y) ? [128, 128, 128] : [0, 0, 0]));
    const { mean } = readFrame(image, zones, 1);

    expect(mean.fly).toBeCloseTo(1, 3);
    expect(mean.gutter).toBeCloseTo(0.2158, 3);
    expect(mean.floor).toBe(0);
  });

  it("takes the floor's brightest pixel outside the wordmark, which has its own ceiling", () => {
    const image = frame((x, y) => (inWordmark(x, y) ? [255, 255, 255] : x === 25 && y === 30 ? [20, 20, 20] : [0, 0, 0]));

    expect(readFrame(image, zones, 1).floorPeak).toBeCloseTo(0.007, 4);
  });

  it("counts pixels in the amber band and keeps the most saturated one", () => {
    const image = frame((x, y) =>
      x === 2 && y === 2 ? [230, 160, 40] : x === 3 && y === 3 ? [200, 150, 90] : [200, 30, 40],
    );
    const { amberPixels, worstAmber } = readFrame(image, zones, 1);

    expect(amberPixels).toBe(2);
    expect(worstAmber).toMatchObject({ x: 2, y: 2 });
  });

  it("finds no amber in red light, dark near-greys, or cold whites", () => {
    const image = frame((x) => (x < 13 ? [200, 30, 40] : x < 26 ? [14, 12, 10] : [235, 240, 255]));

    expect(readFrame(image, zones, 1)).toMatchObject({ amberPixels: 0, worstAmber: null });
  });
});

describe("programMoment", () => {
  it("names the look and the bar of a wall-clock time on the 18-minute broadcast cycle", () => {
    expect(programMoment(0)).toEqual({ seconds: 0, look: "red-room", lookName: "Red room", bar: 0 });
    expect(programMoment((3 * 1080 + 180 + 135) * 1000)).toMatchObject({ look: "cyan-cut", bar: 72 });
    expect(programMoment((1080 - 7.5) * 1000)).toMatchObject({ look: "cold", bar: 92 });
  });
});

const quiet: FrameReading = {
  mean: { fly: 0.05, gutter: 0.02, floor: 0.005 },
  floorPeak: 0.006,
  amberPixels: 0,
  worstAmber: null,
};

/** Samples at 2 Hz from program time 0, each reading changed by `vary` at its index. */
function run(count: number, vary: (i: number, reading: FrameReading) => FrameReading = (_, r) => r): CycleSample[] {
  return Array.from({ length: count }, (_, i) => ({ epochMs: i * 500, reading: vary(i, quiet) }));
}

const withGutter = (gutter: number) => (reading: FrameReading) => ({
  ...reading,
  mean: { ...reading.mean, gutter },
});

describe("summarizeCycle", () => {
  it("reports each zone's peak, its fastest change as a share of that peak per second, and the looks seen", () => {
    const summary = summarizeCycle(run(10, (i, r) => withGutter(i === 5 ? 0.03 : 0.02)(r)));

    expect(summary.zones.gutter.peak).toBeCloseTo(0.03);
    expect(summary.zones.gutter.maxChangePerSecond).toBeCloseTo((0.01 / 0.03) * 2);
    expect(summary.zones.fly.maxChangePerSecond).toBe(0);
    expect(summary.durationSeconds).toBeCloseTo(4.5);
    expect(summary.looksSeen).toEqual(["red-room"]);
  });

  it("finds a reversal: a rise and a fall, each at least 10% of the zone's peak, inside 1 s", () => {
    const series = [0.02, 0.02, 0.03, 0.02, 0.02, 0.02];
    const summary = summarizeCycle(run(series.length, (i, r) => withGutter(series[i]!)(r)));

    expect(summary.reversals).toHaveLength(1);
    expect(summary.reversals[0]).toMatchObject({ zone: "gutter", at: { look: "red-room" } });
    expect(summary.reversals[0]!.at.seconds).toBeCloseTo(1);
  });

  it("reports one reversal per event, not one per pair of samples inside it", () => {
    const series = [0.02, 0.025, 0.03, 0.02, 0.015, 0.02, 0.02];
    expect(summarizeCycle(run(series.length, (i, r) => withGutter(series[i]!)(r))).reversals).toHaveLength(1);
  });

  it("finds no reversal in a slow swell that takes longer than 1 s to turn", () => {
    const series = [0.02, 0.025, 0.03, 0.03, 0.03, 0.025, 0.02];
    expect(summarizeCycle(run(series.length, (i, r) => withGutter(series[i]!)(r))).reversals).toEqual([]);
  });

  it("finds no reversal in changes under 10% of the zone's peak", () => {
    const series = [0.03, 0.0315, 0.03, 0.0315, 0.03];
    expect(summarizeCycle(run(series.length, (i, r) => withGutter(series[i]!)(r))).reversals).toEqual([]);
  });

  it("keeps the floor's brightest pixel and the frame with the most saturated amber, with when they happened", () => {
    const summary = summarizeCycle(
      run(6, (i, r) =>
        i === 2
          ? { ...r, floorPeak: 0.008 }
          : i === 4
            ? { ...r, amberPixels: 3, worstAmber: { x: 1, y: 2, color: { l: 0.7, c: 0.1, h: 60 } } }
            : r,
      ),
    );

    expect(summary.floorPeak).toMatchObject({ luminance: 0.008, at: { seconds: 1 } });
    expect(summary.amber).toMatchObject({ frames: 1, worst: { pixels: 3, x: 1, y: 2, at: { seconds: 2 } } });
  });
});

describe("cycleVerdict", () => {
  it("passes a quiet cycle", () => {
    expect(cycleVerdict(summarizeCycle(run(6)))).toEqual({ failures: [], warnings: [] });
  });

  it("fails on any amber pixel", () => {
    const summary = summarizeCycle(
      run(4, (i, r) => (i === 1 ? { ...r, amberPixels: 1, worstAmber: { x: 0, y: 0, color: { l: 0.7, c: 0.1, h: 60 } } } : r)),
    );
    expect(cycleVerdict(summary).failures).toEqual([expect.stringMatching(/amber/i)]);
  });

  it("fails when the floor's brightest pixel passes the floor ceiling", () => {
    const summary = summarizeCycle(run(4, (i, r) => (i === 1 ? { ...r, floorPeak: zoneCeilings.floor + 0.0001 } : r)));
    expect(cycleVerdict(summary).failures).toEqual([expect.stringMatching(/floor/i)]);
  });

  it("fails on a reversal on the floor, where it would flicker behind the content", () => {
    const series = [0.005, 0.005, 0.007, 0.005, 0.005];
    const summary = summarizeCycle(
      run(series.length, (i, r) => ({ ...r, mean: { ...r.mean, floor: series[i]! } })),
    );
    expect(cycleVerdict(summary).failures).toEqual([expect.stringMatching(/floor.*revers/i)]);
  });

  it("warns, with the look and bar, on a reversal in the fly space or gutters, where moving beams cause them too", () => {
    const series = [0.02, 0.02, 0.03, 0.02, 0.02];
    const { failures, warnings } = cycleVerdict(summarizeCycle(run(series.length, (i, r) => withGutter(series[i]!)(r))));

    expect(failures).toEqual([]);
    expect(warnings).toEqual([expect.stringMatching(/gutter.*Red room.*bar 0\.5/)]);
  });
});
