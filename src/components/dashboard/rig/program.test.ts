import { interpolateOklch, nonNegativeLinear, relativeLuminance } from "./color";
import { looks } from "./looks";
import { lookAt, mixWithHouse, pinnedEpochMs, rigStateAt } from "./program";

const second = 1000;
const minute = 60 * second;
const barMs = 1875; // 128 BPM, 4 beats per bar
const phrase8Ms = 8 * barMs; // 15 s
const phrase16Ms = 16 * barMs; // 30 s
const cycleMs = 12 * minute; // 720 s

describe("broadcast program", () => {
  it("gives each look its own 3-minute window", () => {
    expect(lookAt(0).id).toBe("red-room");
    expect(lookAt(3 * minute - 1).id).toBe("red-room");
    expect(lookAt(3 * minute).id).toBe("violet-haze");
    expect(lookAt(6 * minute - 1).id).toBe("violet-haze");
    expect(lookAt(6 * minute).id).toBe("split");
    expect(lookAt(9 * minute).id).toBe("cold");
    expect(lookAt(12 * minute - 1).id).toBe("cold");
  });

  it("wraps to the start of the 12-minute cycle", () => {
    expect(lookAt(12 * minute).id).toBe("red-room");
    expect(lookAt(15 * minute).id).toBe("violet-haze");
  });

  it("gives every listener the same look at the same wall-clock time", () => {
    const now = Date.UTC(2026, 11, 10, 22, 4, 30);
    expect(lookAt(now)).toEqual(lookAt(now));
    expect(lookAt(now + 12 * minute)).toEqual(lookAt(now));
    // Days hold a whole number of cycles. 22:04:30 UTC is 1324.5 minutes into
    // the day, so 4.5 minutes into a cycle: Violet haze.
    expect(lookAt(now).id).toBe("violet-haze");
  });
});

describe("pinned program time", () => {
  it("pins program time to ?rig-at seconds outside production", () => {
    expect(pinnedEpochMs("?rig-at=200", "development")).toBe(200 * second);
    expect(lookAt(pinnedEpochMs("?rig-at=200", "development")!).name).toBe(
      "Violet haze",
    );
    expect(pinnedEpochMs("?style=techno&rig-at=0", "test")).toBe(0);
  });

  it("ignores ?rig-at in production builds", () => {
    expect(pinnedEpochMs("?rig-at=200", "production")).toBeNull();
  });

  it("ignores a missing or unreadable ?rig-at", () => {
    expect(pinnedEpochMs("", "development")).toBeNull();
    expect(pinnedEpochMs("?rig-at=", "development")).toBeNull();
    expect(pinnedEpochMs("?rig-at=soon", "development")).toBeNull();
    expect(pinnedEpochMs("?rig-at=-5", "development")).toBeNull();
  });
});

describe("rig state modes and periodicity", () => {
  it("gives identical state at t and t + 720 s so every listener sees the same room", () => {
    const samples = [
      0,
      12_345,
      170_000,
      175_000,
      179_999,
      200_000,
      450_500,
      715_250,
      Date.UTC(2026, 11, 10, 22, 4, 30),
    ];
    for (const t of samples) {
      expect(rigStateAt(t + cycleMs, "show")).toEqual(rigStateAt(t, "show"));
      expect(rigStateAt(t, "show")).toEqual(rigStateAt(t, "show"));
    }
  });

  it("returns the same resting state at every time within a look in still mode", () => {
    for (let i = 0; i < looks.length; i += 1) {
      const start = i * 3 * minute;
      const atStart = rigStateAt(start, "still");
      const atMid = rigStateAt(start + 90 * second, "still");
      const atCrossfade = rigStateAt(start + 175 * second, "still");

      expect(atStart.look).toEqual({
        current: looks[i]!.id,
        next: looks[(i + 1) % looks.length]!.id,
        crossfade: 0,
      });
      expect(atStart.room).toEqual({
        haze: looks[i]!.colors.haze,
        backWall: looks[i]!.colors.haze,
        backWallLevel: 1,
      });
      expect(atStart.rows).toHaveLength(6);
      for (const row of atStart.rows) {
        expect(row.colors).toEqual({
          slabs: looks[i]!.colors.frame,
          battens: looks[i]!.colors.bars,
          beams: looks[i]!.colors.beams,
          lenses: looks[i]!.colors.beams,
        });
        expect(row.level).toBe(1);
        expect(row.lenses).toHaveLength(8);
      }
      expect(atStart.structure.level).toBe(0);
      expect(atStart.slabs.level).toBe(1);
      expect(atStart.bars).toEqual([1, 1, 1, 1, 1, 1, 1, 1]);
      expect(atStart.beams.length).toBeGreaterThanOrEqual(12);
      expect(atStart.beams.every((b) => b.intensity === 1)).toBe(true);
      expect(atStart.haze).toEqual({ density: 1, drift: 0 });
      expect(atMid).toEqual(atStart);
      expect(atCrossfade).toEqual(atStart);
    }
  });

  it("parks house lights: bare rig work light at 15% in cold white, with everything else off", () => {
    for (const look of looks) {
      const now = looks.indexOf(look) * 3 * minute + second;
      const state = rigStateAt(now, "house");

      expect(state.look.current).toBe(look.id);
      expect(state.look.crossfade).toBe(0);
      // Cold white work light: near-white, barely tinted, on the cool side of the wheel.
      expect(state.structure.color.l).toBeGreaterThan(0.9);
      expect(state.structure.color.c).toBeLessThan(0.03);
      expect(state.structure.color.h).toBeGreaterThan(180);
      expect(state.structure.color.h).toBeLessThan(270);
      expect(state.structure.level).toBe(0.15);
      expect(state.slabs.level).toBe(0);
      expect(state.room.backWallLevel).toBe(0);
      expect(state.rows).toHaveLength(6);
      expect(state.rows.every((row) => row.level === 0)).toBe(true);
      expect(state.bars).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
      expect(state.beams.every((b) => b.intensity === 0)).toBe(true);
      expect(state.haze.density).toBe(0);
    }
  });

  it("blends smoothly between show and house lights without dipping the combined structure light below 15%", () => {
    // Check at the breath trough (t = 0, slabs.level = 0.65) where any double-scaling dips below 0.15.
    const show = rigStateAt(0, "show");
    const house = rigStateAt(0, "house");

    expect(mixWithHouse(show, house, 0)).toEqual(house);
    expect(mixWithHouse(show, house, 1)).toEqual(show);

    const mid = mixWithHouse(show, house, 0.5);
    expect(mid.structure.level).toBeCloseTo(0.075, 6);
    expect(mid.rows.every((row) => row.level === 0.5)).toBe(true);
    expect(mid.room.backWallLevel).toBeCloseTo(show.room.backWallLevel * 0.5, 6);
    expect(mid.bars).toEqual(show.bars.map((v) => v * 0.5));
    expect(mid.beams.map((b) => b.intensity)).toEqual(
      show.beams.map((b) => b.intensity * 0.5),
    );
    expect(mid.haze.density).toBeCloseTo(show.haze.density * 0.5, 6);

    // Effective slab output (row level * slab level + structure work light) stays strictly
    // monotonic and never dips below 0.15 across the entire transition.
    let prev = 0.15;
    for (let step = 0; step <= 20; step += 1) {
      const sw = step / 20;
      const mixed = mixWithHouse(show, house, sw);
      const effectiveSlab = mixed.rows[0]!.level * mixed.slabs.level + mixed.structure.level;
      expect(effectiveSlab).toBeGreaterThanOrEqual(0.15 - 1e-9);
      expect(effectiveSlab).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = effectiveSlab;
    }
  });
});

describe("look crossfades", () => {
  it("holds each look steady until the last 10 s, then crossfades smoothly in OKLCH", () => {
    for (let i = 0; i < looks.length; i += 1) {
      const current = looks[i]!;
      const next = looks[(i + 1) % looks.length]!;
      const windowStart = i * 3 * minute;

      const midHold = rigStateAt(windowStart + 90 * second, "show");
      expect(midHold.look).toEqual({ current: current.id, next: next.id, crossfade: 0 });
      expect(midHold.room.haze).toEqual(current.colors.haze);
      expect(midHold.room.backWall).toEqual(current.colors.haze);
      expect(midHold.rows[0]!.colors.beams).toEqual(current.colors.beams);

      const atFadeStart = rigStateAt(windowStart + 170 * second, "show");
      expect(atFadeStart.look.crossfade).toBe(0);

      const atMidFade = rigStateAt(windowStart + 175 * second, "show");
      expect(atMidFade.look.current).toBe(current.id);
      expect(atMidFade.look.next).toBe(next.id);
      expect(atMidFade.look.crossfade).toBeCloseTo(0.5, 4);
      expect(atMidFade.rows[0]!.colors.battens).toEqual(
        interpolateOklch(current.colors.bars, next.colors.bars, atMidFade.look.crossfade),
      );
      expect(atMidFade.rows[0]!.colors.beams).toEqual(
        interpolateOklch(current.colors.beams, next.colors.beams, atMidFade.look.crossfade),
      );
      const expectedHaze = interpolateOklch(
        current.colors.haze,
        next.colors.haze,
        atMidFade.look.crossfade,
      );
      expect(atMidFade.room.haze).toEqual(expectedHaze);
      expect(atMidFade.room.backWall).toEqual(expectedHaze);

      const nearEnd = rigStateAt(windowStart + 179.9 * second, "show");
      expect(nearEnd.look.crossfade).toBeGreaterThan(0.99);
      expect(nearEnd.look.crossfade).toBeLessThan(1);
    }
  });
});

describe("phrase clock choreography", () => {
  it("breathes the slabs brightness smoothly over 16 bars", () => {
    const start = rigStateAt(0, "show").slabs.level;
    const mid = rigStateAt(phrase8Ms, "show").slabs.level;
    const end = rigStateAt(phrase16Ms, "show").slabs.level;

    expect(mid).toBeGreaterThan(start + 0.2);
    expect(end).toBeCloseTo(start, 6);
    expect(rigStateAt(phrase16Ms + phrase8Ms, "show").slabs.level).toBeCloseTo(mid, 6);
  });

  it("starts and ends beam pan and tilt sweeps on 8-bar boundaries", () => {
    const eps = 50; // ms around boundary
    for (let phrase = 0; phrase < 8; phrase += 1) {
      const boundary = phrase * phrase8Ms;
      const before = rigStateAt(boundary - eps, "show").beams;
      const at = rigStateAt(boundary, "show").beams;
      const after = rigStateAt(boundary + eps, "show").beams;

      for (let i = 0; i < at.length; i += 1) {
        // Turning point (zero velocity): pan and tilt are locally symmetric around each 8-bar boundary.
        expect(after[i]!.pan).toBeCloseTo(before[i]!.pan, 4);
        expect(after[i]!.tilt).toBeCloseTo(before[i]!.tilt, 4);
        // Velocity at boundary is effectively zero.
        const panSpeed = Math.abs(after[i]!.pan - at[i]!.pan) / (eps / 1000);
        const tiltSpeed = Math.abs(after[i]!.tilt - at[i]!.tilt) / (eps / 1000);
        expect(panSpeed).toBeLessThan(0.1);
        expect(tiltSpeed).toBeLessThan(0.1);
      }
    }

    // Beams actually sweep between consecutive 8-bar boundaries.
    const at0 = rigStateAt(0, "show").beams[0]!;
    const at8 = rigStateAt(phrase8Ms, "show").beams[0]!;
    const at16 = rigStateAt(phrase16Ms, "show").beams[0]!;
    expect(Math.abs(at8.pan - at0.pan)).toBeGreaterThan(10);
    expect(Math.abs(at8.tilt - at0.tilt)).toBeGreaterThan(5);
    expect(at16.pan).toBeCloseTo(at0.pan, 5);
    expect(at16.tilt).toBeCloseTo(at0.tilt, 5);
  });

  it("steps the bar chase on bar boundaries with smooth transitions between bars", () => {
    const barsPerStep = 8;
    // Across each bar, every bar moves monotonically (or holds flat) between its start and end values.
    for (let bar = 0; bar < barsPerStep; bar += 1) {
      const t0 = bar * barMs;
      const start = rigStateAt(t0, "show").bars;
      const end = rigStateAt(t0 + barMs, "show").bars;
      const samples = Array.from({ length: 11 }, (_, k) =>
        rigStateAt(t0 + (barMs * k) / 10, "show").bars,
      );

      for (let i = 0; i < 8; i += 1) {
        const dir = Math.sign(end[i]! - start[i]!);
        for (let k = 1; k < samples.length; k += 1) {
          const diff = samples[k]![i]! - samples[k - 1]![i]!;
          if (dir === 0) {
            expect(Math.abs(diff)).toBeLessThan(1e-9);
          } else {
            expect(diff * dir).toBeGreaterThanOrEqual(-1e-9);
          }
        }
      }
    }

    // The chase actually moves across bars and offsets adjacent bars on each side.
    const bar0 = rigStateAt(0, "show").bars;
    const bar2 = rigStateAt(2 * barMs, "show").bars;
    expect(bar0).not.toEqual(bar2);
    expect(new Set(bar0.slice(0, 4)).size).toBeGreaterThan(1);
  });
});

describe("flash guard (full 12-minute cycle at 60 Hz)", () => {
  it("has no cuts, no 1 s brightness reversals >= 10% of peak, and beam speed <= 12°/s", () => {
    const hz = 60;
    const dtMs = 1000 / hz;
    const totalSamples = (cycleMs / 1000) * hz; // 43,200 samples
    const windowSize = hz; // 1 second

    const first = rigStateAt(0, "show");
    const fixtureCount = 1 + 1 + first.bars.length + first.beams.length + 1;
    const luminances = Array.from(
      { length: fixtureCount },
      () => new Float64Array(totalSamples),
    );
    const peaks = new Float64Array(fixtureCount);

    let maxBeamPanSpeed = 0;
    let maxBeamTiltSpeed = 0;
    let prevBeams = first.beams;

    for (let s = 0; s < totalSamples; s += 1) {
      const state = rigStateAt(s * dtMs, "show");
      const frontRow = state.rows[0]!;
      const slabsY = relativeLuminance(nonNegativeLinear(frontRow.colors.slabs));
      const backWallY = relativeLuminance(nonNegativeLinear(state.room.backWall));
      const barsY = relativeLuminance(nonNegativeLinear(frontRow.colors.battens));
      const beamsY = relativeLuminance(nonNegativeLinear(frontRow.colors.beams));
      const hazeY = relativeLuminance(nonNegativeLinear(state.room.haze));

      let idx = 0;
      const record = (lum: number) => {
        luminances[idx]![s] = lum;
        if (lum > peaks[idx]!) peaks[idx] = lum;
        idx += 1;
      };

      record(state.slabs.level * frontRow.level * slabsY);
      record(state.room.backWallLevel * backWallY);
      for (const level of state.bars) record(level * barsY);
      for (const beam of state.beams) record(beam.intensity * beamsY);
      record(state.haze.density * hazeY);

      if (s > 0) {
        for (let b = 0; b < state.beams.length; b += 1) {
          const panSpeed = Math.abs(state.beams[b]!.pan - prevBeams[b]!.pan) * hz;
          const tiltSpeed = Math.abs(state.beams[b]!.tilt - prevBeams[b]!.tilt) * hz;
          if (panSpeed > maxBeamPanSpeed) maxBeamPanSpeed = panSpeed;
          if (tiltSpeed > maxBeamTiltSpeed) maxBeamTiltSpeed = tiltSpeed;
        }
      }
      prevBeams = state.beams;
    }

    // Also check wraparound from last sample back to sample 0.
    for (let b = 0; b < first.beams.length; b += 1) {
      const panSpeed = Math.abs(first.beams[b]!.pan - prevBeams[b]!.pan) * hz;
      const tiltSpeed = Math.abs(first.beams[b]!.tilt - prevBeams[b]!.tilt) * hz;
      if (panSpeed > maxBeamPanSpeed) maxBeamPanSpeed = panSpeed;
      if (tiltSpeed > maxBeamTiltSpeed) maxBeamTiltSpeed = tiltSpeed;
    }

    expect(maxBeamPanSpeed).toBeLessThanOrEqual(12);
    expect(maxBeamTiltSpeed).toBeLessThanOrEqual(12);

    // Check every fixture for cuts (> 0.01 per sample) and 1 s opposing changes (>= 10% of peak).
    // The first reversal is recorded and asserted once: an expect per window is
    // ~780k calls, which pushed this test past the 5 s timeout on CI.
    let reversal: string | null = null;
    for (let f = 0; f < fixtureCount; f += 1) {
      const series = luminances[f]!;
      const threshold = 0.1 * peaks[f]!;

      // 1. No sample-to-sample cut above 0.01 (including wraparound).
      let maxStep = 0;
      for (let s = 0; s < totalSamples; s += 1) {
        const next = series[(s + 1) % totalSamples]!;
        const step = Math.abs(next - series[s]!);
        if (step > maxStep) maxStep = step;
      }
      expect(maxStep, `fixture ${f} max sample step`).toBeLessThanOrEqual(0.01);

      // 2. No pair of opposing changes, each >= 10% of peak, inside any 1 s window (including wraparound).
      // In any 1 s window [s, s + 60], track max total rise and max total drop.
      // Specifically, if there exist a < b < c (or drop then rise) in the window such that
      // rise >= threshold AND drop >= threshold, that's a reversal.
      for (let s = 0; s < totalSamples; s += 1) {
        let minSoFar = series[s]!;
        let maxSoFar = series[s]!;
        let maxRise = 0;
        let maxDrop = 0;
        for (let k = 1; k <= windowSize; k += 1) {
          const val = series[(s + k) % totalSamples]!;
          if (val - minSoFar > maxRise) maxRise = val - minSoFar;
          if (maxSoFar - val > maxDrop) maxDrop = maxSoFar - val;
          if (val < minSoFar) minSoFar = val;
          if (val > maxSoFar) maxSoFar = val;
        }
        if (maxRise >= threshold && maxDrop >= threshold) {
          reversal ??= `fixture ${f} reversed inside 1 s window starting at ${(s / hz).toFixed(2)} s (rise=${maxRise.toFixed(4)}, drop=${maxDrop.toFixed(4)}, 10% peak=${threshold.toFixed(4)})`;
        }
      }
    }
    expect(reversal).toBeNull();
  });
});
