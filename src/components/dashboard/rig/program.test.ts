import { interpolateViaNeutral, nonNegativeLinear, relativeLuminance } from "./color";
import { cueListFor, cueMove } from "./cues";
import { looks, type FixtureColors, type Look, type Oklch } from "./looks";
import { lookAt, mixWithHouse, pinnedEpochMs, playOffsetMs, rigStateAt, type RigRowState } from "./program";
import { aimedPan, computeRoom } from "./room";
import { standardLayouts } from "./room-fixtures";

const second = 1000;
const minute = 60 * second;
const barMs = 1875; // 128 BPM, 4 beats per bar
const phrase8Ms = 8 * barMs; // 15 s
const phrase16Ms = 16 * barMs; // 30 s
const lookWindowMs = 3 * minute; // 96 bars
const cycleMs = 18 * minute; // 1080 s
const fixtureRoles = ["strips", "battens", "beams", "lenses"] as const;
/** What a row shows in a look: the second hero row (row 1) throws the look's own second-row beams, if it has them. */
const rowColorsOf = (look: Look, row: number): FixtureColors =>
  row === 1 && look.secondRowBeams ? { ...look.fixtures, beams: look.secondRowBeams } : look.fixtures;

describe("broadcast program", () => {
  it("gives each look its own 3-minute window, in broadcast order", () => {
    const order = [
      "red-room",
      "cyan-cut",
      "violet-haze",
      "green-rig",
      "acid-split",
      "cold",
    ];
    expect(looks.map((look) => look.id)).toEqual(order);
    order.forEach((id, n) => {
      expect(lookAt(n * lookWindowMs).id).toBe(id);
      expect(lookAt((n + 1) * lookWindowMs - 1).id).toBe(id);
    });
  });

  it("holds 96 bars per look: the window is exactly 96 bars at 128 BPM", () => {
    expect(96 * barMs).toBe(lookWindowMs);
  });

  it("wraps to the start of the 18-minute cycle", () => {
    expect(lookAt(18 * minute).id).toBe("red-room");
    expect(lookAt(21 * minute).id).toBe("cyan-cut");
    expect(lookAt(-1).id).toBe("cold");
  });

  it("gives every listener the same look at the same wall-clock time", () => {
    const now = Date.UTC(2026, 11, 10, 22, 4, 30);
    expect(lookAt(now)).toEqual(lookAt(now));
    expect(lookAt(now + cycleMs)).toEqual(lookAt(now));
    // Days hold a whole number of 18-minute cycles (80). 22:04:30 UTC is 1324.5
    // minutes into the day, so 10.5 minutes into a cycle: Green rig.
    expect(lookAt(now).id).toBe("green-rig");
  });
});

describe("pinned program time", () => {
  it("pins program time to ?rig-at seconds outside production", () => {
    expect(pinnedEpochMs("?rig-at=200", "development")).toBe(200 * second);
    expect(lookAt(pinnedEpochMs("?rig-at=200", "development")!).name).toBe(
      "Cyan cut",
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

describe("playing from a point in the show", () => {
  // Wall times: one on a cycle boundary, one mid-cycle, one far from either.
  const wallTimes = [0, 90 * second + 123, 7 * cycleMs + 641_237];
  const wrap = (ms: number) => ((ms % cycleMs) + cycleMs) % cycleMs;

  it.each(wallTimes)(
    "starts the show at ?rig-play seconds, in Violet haze bar 8, at wall time %i",
    (now) => {
      const offset = playOffsetMs("?rig-play=375", "development", now);

      expect(wrap(now + offset)).toBe(375 * second);
      expect(lookAt(now + offset).id).toBe("violet-haze");
      // 2 looks of 180 s, then 8 bars of 1.875 s.
      expect(375 * second).toBe(2 * lookWindowMs + 8 * barMs);
    },
  );

  it.each(wallTimes)("keeps playing in real time from there, at wall time %i", (now) => {
    const offset = playOffsetMs("?rig-play=375", "development", now);

    // 375 s + 165 s = 540 s: the start of Green rig.
    expect(lookAt(now + 165 * second + offset).id).toBe("green-rig");
    // 375 s + 705 s = 1080 s: the cycle wraps back to Red room.
    expect(lookAt(now + 705 * second + offset).id).toBe("red-room");
    expect(wrap(now + 705 * second + offset)).toBe(0);
  });

  it("wraps seconds past the 1080 s cycle", () => {
    const now = 90 * second + 123;
    const offset = playOffsetMs("?rig-play=1455", "development", now);

    expect(wrap(now + offset)).toBe(375 * second);
  });

  it("reads ?rig-play among other parameters", () => {
    expect(wrap(playOffsetMs("?style=techno&rig-play=0", "test", 12_345) + 12_345)).toBe(0);
  });

  it("ignores ?rig-play in production builds", () => {
    expect(playOffsetMs("?rig-play=375", "production", 12_345)).toBe(0);
  });

  it("ignores a missing or unreadable ?rig-play", () => {
    expect(playOffsetMs("", "development", 12_345)).toBe(0);
    expect(playOffsetMs("?rig-play=", "development", 12_345)).toBe(0);
    expect(playOffsetMs("?rig-play=soon", "development", 12_345)).toBe(0);
    expect(playOffsetMs("?rig-play=-5", "development", 12_345)).toBe(0);
  });
});

describe("rig state modes and periodicity", () => {
  it("gives identical state at t and t + 1080 s so every listener sees the same room", () => {
    const samples = [
      0,
      12_345,
      170_000,
      175_000,
      179_999,
      200_000,
      // Inside each look's rolling dark change.
      ...looks.flatMap((_, n) => [
        n * lookWindowMs + 165_000,
        n * lookWindowMs + 168_400,
        n * lookWindowMs + 172_500,
        n * lookWindowMs + 176_100,
        n * lookWindowMs + 178_900,
      ]),
      450_500,
      715_250,
      1_079_999,
      Date.UTC(2026, 11, 10, 22, 4, 30),
    ];
    for (const t of samples) {
      expect(rigStateAt(t + cycleMs, "show")).toEqual(rigStateAt(t, "show"));
      expect(rigStateAt(t, "show")).toEqual(rigStateAt(t, "show"));
    }
  });

  it("returns the same resting state at every time within a look in still mode", () => {
    for (let i = 0; i < looks.length; i += 1) {
      const look = looks[i]!;
      const start = i * lookWindowMs;
      const atStart = rigStateAt(start, "still");
      const atMid = rigStateAt(start + 90 * second, "still");
      const inChange = rigStateAt(start + 172 * second, "still");
      const atLastBar = rigStateAt(start + lookWindowMs - 1, "still");

      expect(atStart.look).toEqual({
        current: look.id,
        next: looks[(i + 1) % looks.length]!.id,
        change: 0,
      });
      expect(atStart.room).toEqual({
        haze: look.room.haze,
        backWall: look.room.backWall,
        backWallLevel: 1,
      });
      expect(atStart.rows).toHaveLength(6);
      for (const [r, row] of atStart.rows.entries()) {
        expect(row.colors).toEqual(rowColorsOf(look, r));
        expect(row.level).toBe(1);
      }
      expect(atStart.structure.level).toBe(0);
      expect(atStart.strips.level).toBe(1);
      for (const row of atStart.rows) expect(row.batten).toBe(1);
      expect(atStart.heads).toHaveLength(16);
      // The converge pose at full arc: every head lit, gathered, and at the converge move's pose at bar 72.
      atStart.heads.forEach((head, h) => {
        expect(head.intensity).toBe(1);
        expect(head.converge).toBe(1);
        expect(head.pan).toBe(cueMove("converge", h, 72).pan);
        expect(head.tilt).toBe(cueMove("converge", h, 72).tilt);
      });
      expect(atStart.arc).toBe(1);
      expect(atStart.cue).toEqual({ current: "converge", next: "converge", morph: 0 });
      for (const row of atStart.rows) expect(row.lenses).toEqual([1, 1, 1, 1, 1, 1, 1, 1]);
      expect(atStart.haze).toEqual({ density: 1, nearDrift: 0, farDrift: 0 });
      expect(atMid).toEqual(atStart);
      expect(inChange).toEqual(atStart);
      expect(atLastBar).toEqual(atStart);
    }
  });

  it("parks house lights: bare rig work light at 15% in cold white, with everything else off", () => {
    for (const look of looks) {
      const now = looks.indexOf(look) * lookWindowMs + second;
      const state = rigStateAt(now, "house");

      expect(state.look.current).toBe(look.id);
      expect(state.look.change).toBe(0);
      expect(state.room.haze).toEqual(look.room.haze);
      expect(state.room.backWall).toEqual(look.room.backWall);
      // Cold white work light: near-white, barely tinted, on the cool side of the wheel.
      expect(state.structure.color.l).toBeGreaterThan(0.9);
      expect(state.structure.color.c).toBeLessThan(0.03);
      expect(state.structure.color.h).toBeGreaterThan(180);
      expect(state.structure.color.h).toBeLessThan(270);
      expect(state.structure.level).toBe(0.15);
      expect(state.strips.level).toBe(0);
      expect(state.room.backWallLevel).toBe(0);
      expect(state.rows).toHaveLength(6);
      expect(state.rows.every((row) => row.level === 0)).toBe(true);
      expect(state.rows.every((row) => row.batten === 0)).toBe(true);
      expect(state.heads).toHaveLength(16);
      expect(state.heads.every((head) => head.intensity === 0)).toBe(true);
      expect(state.arc).toBe(0);
      expect(state.rows.every((row) => row.lenses.every((lens) => lens === 0))).toBe(true);
      expect(state.haze).toEqual({ density: 0, nearDrift: 0, farDrift: 0 });
    }
  });

  it("lights the LED wall at full level in the still, and leaves it dark in house lights", () => {
    for (const look of looks) {
      const now = looks.indexOf(look) * lookWindowMs + 90 * second;
      expect(rigStateAt(now, "still").ledWall.level).toBe(1);
      expect(rigStateAt(now, "house").ledWall.level).toBe(0);
    }
  });

  it("scales the LED wall's level with the show's weight when mixing in house lights", () => {
    const show = rigStateAt(90 * second, "show");
    const house = rigStateAt(90 * second, "house");
    expect(show.ledWall.level).toBe(1);
    for (const weight of [0, 0.25, 0.5, 1]) {
      expect(mixWithHouse(show, house, weight).ledWall.level).toBeCloseTo(weight, 9);
    }
  });

  it("blends smoothly between show and house lights without dipping the combined structure light below 15%", () => {
    // Check at the breath trough (t = 0, strips.level = 0.65) where any double-scaling dips below 0.15.
    const show = rigStateAt(0, "show");
    const house = rigStateAt(0, "house");

    expect(mixWithHouse(show, house, 0)).toEqual(house);
    expect(mixWithHouse(show, house, 1)).toEqual(show);

    const mid = mixWithHouse(show, house, 0.5);
    expect(mid.structure.level).toBeCloseTo(0.075, 6);
    expect(mid.rows.every((row) => row.level === 0.5)).toBe(true);
    expect(mid.room.backWallLevel).toBeCloseTo(show.room.backWallLevel * 0.5, 6);
    expect(mid.rows.map((row) => row.batten)).toEqual(show.rows.map((row) => row.batten));
    expect(mid.heads.map((head) => head.intensity)).toEqual(
      show.heads.map((head) => head.intensity * 0.5),
    );
    expect(mid.rows.map((row) => row.lenses)).toEqual(show.rows.map((row) => row.lenses));
    expect(mid.haze.density).toBeCloseTo(show.haze.density * 0.5, 6);
    expect(mid.haze.nearDrift).toBe(show.haze.nearDrift);
    expect(mid.haze.farDrift).toBe(show.haze.farDrift);
    expect(mid.cue).toEqual(show.cue);
    expect(mid.arc).toBe(show.arc);

    // Effective strip output (row level * strip level + structure work light) stays strictly
    // monotonic and never dips below 0.15 across the entire transition.
    let prev = 0.15;
    for (let step = 0; step <= 20; step += 1) {
      const sw = step / 20;
      const mixed = mixWithHouse(show, house, sw);
      const effectiveStrip = mixed.rows[0]!.level * mixed.strips.level + mixed.structure.level;
      expect(effectiveStrip).toBeGreaterThanOrEqual(0.15 - 1e-9);
      expect(effectiveStrip).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = effectiveStrip;
    }
  });
});

const changeStartMs = 165_000;

/** Program time of row k's first dark sample, in window ms. */
const rowDarkStartMs = (k: number) => (90 + k / 2) * barMs;

function sameColor(a: Oklch, b: Oklch) {
  return a.l === b.l && a.c === b.c && a.h === b.h;
}

describe("look change", () => {
  it("changes look only at 180 s boundaries and wraps at 1080 s", () => {
    let previous = rigStateAt(0, "show").look.current;
    const boundaries: number[] = [];
    for (let t = 1000; t <= cycleMs; t += 1000) {
      const current = rigStateAt(t, "show").look.current;
      if (current !== previous) boundaries.push(t);
      previous = current;
    }
    expect(boundaries).toEqual([180, 360, 540, 720, 900, 1080].map((s) => s * second));
    expect(rigStateAt(cycleMs, "show").look.current).toBe("red-room");
    expect(rigStateAt(cycleMs - 1, "show").look.current).toBe("cold");
    expect(rigStateAt(cycleMs - 1, "show").look.next).toBe("red-room");
  });

  it("holds change at 0 until the last 8 bars, then rises 0 to 1 across them", () => {
    for (let n = 0; n < looks.length; n += 1) {
      const start = n * lookWindowMs;
      for (const offset of [0, 90_000, 150_000, 165_000 - 1, 165_000]) {
        expect(rigStateAt(start + offset, "show").look.change).toBe(0);
      }

      const samples = Array.from({ length: 150 }, (_, k) =>
        rigStateAt(start + changeStartMs + k * 100, "show").look.change,
      );
      expect(samples[0]).toBe(0);
      expect(samples[75]).toBeCloseTo(0.5, 9);
      samples.forEach((change, k) => {
        expect(change).toBeCloseTo(k / 150, 9);
      });
      expect(rigStateAt(start + lookWindowMs - 1, "show").look.change).toBeLessThan(1);
      expect(rigStateAt(start + lookWindowMs - 1, "show").look.change).toBeGreaterThan(0.999);
    }
  });

  it("holds each look's room and fixtures steady until the change window", () => {
    for (let n = 0; n < looks.length; n += 1) {
      const current = looks[n]!;
      const midHold = rigStateAt(n * lookWindowMs + 90 * second, "show");
      expect(midHold.look.current).toBe(current.id);
      expect(midHold.look.next).toBe(looks[(n + 1) % looks.length]!.id);
      expect(midHold.room.haze).toEqual(current.room.haze);
      expect(midHold.room.backWall).toEqual(current.room.backWall);
      expect(midHold.rows).toHaveLength(6);
      for (const [r, row] of midHold.rows.entries()) {
        expect(row.colors).toEqual(rowColorsOf(current, r));
        expect(row.level).toBe(1);
      }
    }
  });

  it("crossfades the room's haze and back wall through neutral over the change window", () => {
    for (let n = 0; n < looks.length; n += 1) {
      const current = looks[n]!;
      const next = looks[(n + 1) % looks.length]!;
      const start = n * lookWindowMs;

      const mid = rigStateAt(start + 172_500, "show");
      expect(mid.look.change).toBeCloseTo(0.5, 9);
      // Halfway through the change the cosine ease is at 0.5: the neutral waypoint.
      expect(mid.room.haze.l).toBeCloseTo((current.room.haze.l + next.room.haze.l) / 2, 9);
      expect(mid.room.backWall.l).toBeCloseTo(
        (current.room.backWall.l + next.room.backWall.l) / 2,
        9,
      );
      expect(mid.room.haze.c).toBeLessThan(1e-6);

      const quarter = rigStateAt(start + 168_750, "show");
      expect(quarter.room.haze).toEqual(
        interpolateViaNeutral(current.room.haze, next.room.haze, 0.5 - 0.5 * Math.cos(Math.PI * 0.25)),
      );

      const end = rigStateAt(start + lookWindowMs - 1, "show");
      expect(end.room.haze.l).toBeCloseTo(next.room.haze.l, 4);
      expect(end.room.haze.c).toBeCloseTo(next.room.haze.c, 4);
    }
  });
});

describe("rolling dark change", () => {
  const stepMs = 0.5;
  const samplesPerWindow = Math.round((lookWindowMs - changeStartMs) / stepMs);

  it("takes each row dark half a bar after the row in front of it", () => {
    const start = 2 * lookWindowMs;
    const firstDark: number[] = Array(6).fill(Number.NaN);
    for (let k = 0; k < samplesPerWindow; k += 1) {
      const t = changeStartMs + k * stepMs;
      const { rows } = rigStateAt(start + t, "show");
      rows.forEach((row, r) => {
        if (row.level === 0 && Number.isNaN(firstDark[r]!)) firstDark[r] = t;
      });
    }
    firstDark.forEach((t, r) => {
      expect(t, `row ${r}`).toBe(rowDarkStartMs(r));
      if (r > 0) expect(t - firstDark[r - 1]!, `row ${r}`).toBe(barMs / 2);
    });
  });

  it("fades each row down over 2 bars, holds dark for half a bar, and rises over 2 bars", () => {
    const levelAt = (row: number, barsIntoWindow: number) =>
      rigStateAt(barsIntoWindow * barMs, "show").rows[row]!.level;
    for (let k = 0; k < 6; k += 1) {
      const begin = 88 + k / 2;
      expect(levelAt(k, begin)).toBe(1);
      expect(levelAt(k, begin + 1)).toBeCloseTo(0.5, 9);
      expect(levelAt(k, begin + 2)).toBe(0);
      expect(levelAt(k, begin + 2.25)).toBe(0);
      expect(levelAt(k, begin + 2.5 - 1e-6)).toBe(0);
      expect(levelAt(k, begin + 3.5)).toBeCloseTo(0.5, 9);
      expect(levelAt(k, begin + 4.5)).toBe(1);
    }
  });

  it("takes the LED wall dark and brings it back with row 1, through every look's change", () => {
    for (let n = 0; n < looks.length; n += 1) {
      const start = n * lookWindowMs;
      let sawDark = false;
      for (let t = changeStartMs; t < lookWindowMs; t += 250) {
        const state = rigStateAt(start + t, "show");
        expect(state.ledWall.level, `look ${n} at ${t} ms`).toBe(state.rows[1]!.level);
        if (state.ledWall.level === 0) sawDark = true;
      }
      expect(sawDark, `look ${n}`).toBe(true);
    }
  });

  it("is back at level 1 on every row before the window ends, so the roll ends inside it", () => {
    for (let n = 0; n < looks.length; n += 1) {
      const start = n * lookWindowMs;
      for (const row of rigStateAt(start + 95 * barMs, "show").rows) expect(row.level).toBe(1);
      for (const row of rigStateAt(start + lookWindowMs - 1, "show").rows) expect(row.level).toBe(1);
    }
  });

  it("shows the old look's fixtures first and the new look's after the dark hold, never a blend", () => {
    const old = looks[0]!;
    const next = looks[1]!;
    const row0 = (barsIn: number) => rigStateAt(barsIn * barMs, "show").rows[0]!.colors;
    expect(row0(87)).toEqual(rowColorsOf(old, 0));
    expect(row0(90.2)).toEqual(rowColorsOf(old, 0));
    expect(row0(90.4)).toEqual(rowColorsOf(next, 0));
    expect(row0(95)).toEqual(rowColorsOf(next, 0));
    expect(row0(95.99)).toEqual(rowColorsOf(next, 0));
    // The back row is still on the old look while the front row has finished.
    const back = (barsIn: number) => rigStateAt(barsIn * barMs, "show").rows[5]!.colors;
    expect(back(92)).toEqual(rowColorsOf(old, 5));
    expect(back(92.7)).toEqual(rowColorsOf(old, 5));
    expect(back(92.8)).toEqual(rowColorsOf(next, 5));
    expect(back(94)).toEqual(rowColorsOf(next, 5));
  });

  describe("Green rig's white fan", () => {
    const greenIndex = looks.findIndex((look) => look.id === "green-rig");
    const green = looks[greenIndex]!;
    const greenStart = greenIndex * lookWindowMs;
    const isColdWhite = (color: Oklch) => color.l > 0.9 && color.c < 0.03;
    const isGreen = (color: Oklch) => color.c > 0.1 && Math.round(color.h) === 150;

    it("throws cold-white beams from the second row over green beams from the front row, at every bar of the look before its change, in the show", () => {
      for (let bar = 0; bar < 88; bar += 1) {
        const rows = rigStateAt(greenStart + bar * barMs, "show").rows;
        expect(isGreen(rows[0]!.colors.beams), `bar ${bar} row 0 beams`).toBe(true);
        expect(isColdWhite(rows[1]!.colors.beams), `bar ${bar} row 1 beams`).toBe(true);
      }
    });

    it.each(["still", "house"] as const)("throws the same cold-white and green beams in %s mode", (mode) => {
      const rows = rigStateAt(greenStart + 90 * second, mode).rows;
      expect(isGreen(rows[0]!.colors.beams)).toBe(true);
      expect(isColdWhite(rows[1]!.colors.beams)).toBe(true);
    });

    it("keeps the second row's lenses, strip and battens green, and every other row's beams green", () => {
      for (const mode of ["show", "still", "house"] as const) {
        const rows = rigStateAt(greenStart + 40 * barMs, mode).rows;
        for (const role of ["strips", "battens", "lenses"] as const) {
          expect(rows[1]!.colors[role], `${mode} ${role}`).toEqual(green.fixtures[role]);
        }
        for (const [r, row] of rows.entries()) {
          if (r !== 1) expect(isGreen(row.colors.beams), `${mode} row ${r} beams`).toBe(true);
        }
      }
    });

    it("swaps the second row's beams to cold white only while that row is dark, going in from Violet haze", () => {
      const start = greenStart - lookWindowMs;
      const beams = (barsIn: number) => rigStateAt(start + barsIn * barMs, "show").rows[1]!;
      // Row 1 starts its roll at bar 88.5: fade ends at 90.5, swaps mid hold at 90.75, rises from 91 to 93.
      expect(beams(90.4).colors.beams).toEqual(looks[greenIndex - 1]!.fixtures.beams);
      expect(beams(90.4).level).toBeGreaterThan(0);
      expect(beams(90.6).level).toBe(0);
      expect(beams(90.6).colors.beams).toEqual(looks[greenIndex - 1]!.fixtures.beams);
      expect(beams(90.9).level).toBe(0);
      expect(isColdWhite(beams(90.9).colors.beams)).toBe(true);
      expect(isColdWhite(beams(94).colors.beams)).toBe(true);
    });

    it("swaps the second row's beams from cold white to the next look's only while that row is dark, going out to Acid split", () => {
      const beams = (barsIn: number) => rigStateAt(greenStart + barsIn * barMs, "show").rows[1]!;
      const next = looks[greenIndex + 1]!;
      expect(isColdWhite(beams(90.4).colors.beams)).toBe(true);
      expect(isColdWhite(beams(90.6).colors.beams)).toBe(true);
      expect(beams(90.6).level).toBe(0);
      expect(beams(90.9).level).toBe(0);
      expect(beams(90.9).colors.beams).toEqual(next.fixtures.beams);
      expect(beams(94).colors.beams).toEqual(next.fixtures.beams);
    });
  });

  it("changes a fixture's color only while its row is dark, and only ever between the old and new look", () => {
    const hz = 60;
    for (let n = 0; n < looks.length; n += 1) {
      const old = looks[n]!;
      const next = looks[(n + 1) % looks.length]!;
      const start = n * lookWindowMs;
      let previous = rigStateAt(start + 160 * second, "show");
      for (let s = 1; s <= 24 * hz; s += 1) {
        const state = rigStateAt(start + 160 * second + (s * second) / hz, "show");
        state.rows.forEach((row, r) => {
          for (const role of fixtureRoles) {
            const color = row.colors[role];
            const isOld = sameColor(color, rowColorsOf(old, r)[role]);
            const isNew = sameColor(color, rowColorsOf(next, r)[role]);
            if (!isOld && !isNew) {
              throw new Error(`${old.name} -> ${next.name} row ${r} ${role} showed a blend at sample ${s}`);
            }
            if (!sameColor(color, previous.rows[r]!.colors[role])) {
              if (row.level !== 0 || previous.rows[r]!.level !== 0) {
                throw new Error(
                  `${old.name} -> ${next.name} row ${r} ${role} changed color while lit at sample ${s}`,
                );
              }
            }
          }
        });
        previous = state;
      }
    }
  });

  it("dims each row's strip with its row, so the roll travels down the lit truss", () => {
    const old = looks[3]!;
    const next = looks[4]!;
    // 2.2 bars after the front row's fade ended: row 0 is dark, the back row has not begun to fade.
    const state = rigStateAt(3 * lookWindowMs + 90.2 * barMs, "show");
    const stripLight = (row: number) => state.strips.level * state.rows[row]!.level;

    expect(stripLight(0)).toBe(0);
    expect(stripLight(5)).toBeGreaterThan(0.6);
    expect(state.rows[5]!.colors.strips).toEqual(old.fixtures.strips);
    expect(sameColor(old.fixtures.strips, next.fixtures.strips)).toBe(false);
    for (let r = 1; r < 5; r += 1) {
      expect(stripLight(r), `row ${r} is no darker than the row in front of it`).toBeGreaterThanOrEqual(
        stripLight(r - 1),
      );
    }
  });

  it("gives a row's strip the new look's color while the row is dark, before it rises", () => {
    const old = looks[3]!;
    const next = looks[4]!;
    // 90.4 bars in: row 0 is past its swap, mid dark hold; the back row has not begun to fade.
    const state = rigStateAt(3 * lookWindowMs + 90.4 * barMs, "show");

    expect(state.rows[0]!.level).toBe(0);
    expect(state.rows[0]!.colors.strips).toEqual(next.fixtures.strips);
    expect(state.rows[5]!.level).toBe(1);
    expect(state.rows[5]!.colors.strips).toEqual(old.fixtures.strips);
  });

  it("takes each row's battens dark with their row while the change rolls down the truss", () => {
    // 90 bars in: row 0 is dark, row 1 (half a bar behind) is still fading down.
    const state = rigStateAt(90 * barMs, "show");
    expect(state.rows[0]!.level).toBe(0);
    expect(state.rows[1]!.level).toBeGreaterThan(0);

    // The renderer lights a batten at batten x level, and no row's chase level is zero.
    const lit = (row: RigRowState) => row.batten * row.level;
    expect(lit(state.rows[0]!)).toBe(0);
    expect(lit(state.rows[1]!)).toBeGreaterThan(0);
    expect(lit(state.rows[5]!)).toBeGreaterThan(0);

    const before = rigStateAt(87 * barMs, "show");
    expect(before.rows.every((row) => lit(row) > 0)).toBe(true);
  });

  it("takes each hero head dark with its own row: the front row's heads before the second row's", () => {
    // 90 bars in: row 0 is dark, row 1 (half a bar behind) is still fading down.
    const state = rigStateAt(90 * barMs, "show");
    expect(state.rows[0]!.level).toBe(0);
    expect(state.rows[1]!.level).toBeGreaterThan(0);

    state.heads.slice(0, 8).forEach((head, i) => expect(head.intensity, `head ${i}`).toBe(0));
    // The second row's heads that are lit at this point of the phrase follow their row's level.
    for (const h of [8, 9, 10, 13, 14, 15]) {
      expect(state.heads[h]!.intensity, `head ${h}`).toBe(state.rows[1]!.level);
    }

    const before = rigStateAt(86 * barMs, "show");
    for (const h of [0, 1, 2, 5, 6, 7, 8, 9, 10, 13, 14, 15]) {
      expect(before.heads[h]!.intensity, `head ${h}`).toBe(1);
    }
  });
});

describe("phrase clock choreography", () => {
  it("breathes the strips brightness smoothly over 16 bars", () => {
    const start = rigStateAt(0, "show").strips.level;
    const mid = rigStateAt(phrase8Ms, "show").strips.level;
    const end = rigStateAt(phrase16Ms, "show").strips.level;

    expect(mid).toBeGreaterThan(start + 0.2);
    expect(end).toBeCloseTo(start, 6);
    expect(rigStateAt(phrase16Ms + phrase8Ms, "show").strips.level).toBeCloseTo(mid, 6);
  });

  it("gives each of the 16 heads its own pose, with pan, tilt, intensity and converge", () => {
    for (const bars of [0, 20, 50]) {
      const { heads } = rigStateAt(bars * barMs, "show");
      expect(heads).toHaveLength(16);
      for (const head of heads) {
        expect(Object.keys(head).sort()).toEqual(["converge", "intensity", "pan", "tilt"]);
      }
      expect(new Set(heads.slice(0, 8).map((head) => head.pan)).size, `bar ${bars}`).toBeGreaterThan(5);
      expect(new Set(heads.slice(8).map((head) => head.pan)).size, `bar ${bars}`).toBeGreaterThan(5);
    }
  });

  it("performs the look's cue list: every head takes the pose of the move its slot calls for", () => {
    for (const [n, look] of looks.entries()) {
      const list = cueListFor(look.id);
      // Four bars into a slot the morph is done, so the slot's move is the whole pose.
      for (const slot of [0, 1, 2, 3, 5]) {
        for (const offset of [6.5, 10.5]) {
          const bars = slot * 16 + offset;
          const state = rigStateAt(n * lookWindowMs + bars * barMs, "show");
          expect(state.cue.current, `${look.id} slot ${slot} + ${offset}`).toBe(list[slot]);
          state.heads.forEach((head, h) => {
            expect(head.pan, `${look.id} slot ${slot} head ${h}`).toBeCloseTo(cueMove(list[slot]!, h, bars).pan, 9);
            expect(head.tilt, `${look.id} slot ${slot} head ${h}`).toBeCloseTo(cueMove(list[slot]!, h, bars).tilt, 9);
          });
        }
      }
    }
  });

  it("names the cue and how far the morph has run, changing cues only on bar boundaries", () => {
    const look = looks[2]!;
    const list = cueListFor(look.id);
    const start = 2 * lookWindowMs;
    const at = (bars: number) => rigStateAt(start + bars * barMs, "show").cue;

    expect(at(16)).toEqual({ current: list[0], next: list[1], morph: 0 });
    expect(at(17)).toEqual({ current: list[0], next: list[1], morph: 0.25 });
    expect(at(18)).toEqual({ current: list[0], next: list[1], morph: 0.5 });
    expect(at(20)).toEqual({ current: list[1], next: list[2], morph: 0 });
    // The last bars of a slot name the move that comes next, and the new slot picks up from there.
    expect(at(31.99).next).toBe(list[2]);
    expect(at(32).current).toBe(list[1]);
    expect(at(32).next).toBe(list[2]);
    // Slot 1 of a look morphs from the previous look's closing move.
    expect(at(0).current).toBe(cueListFor(looks[1]!.id)[5]);
    expect(at(0).next).toBe(list[0]);
    // Slot 5 hands over to the next look's first move.
    expect(at(95.99).next).toBe(cueListFor(looks[3]!.id)[0]);

    let previous = at(0);
    for (let step = 1; step < 96 * 4; step += 1) {
      const bar = step / 4;
      const cue = at(bar);
      if (cue.current !== previous.current || cue.next !== previous.next) {
        expect(step % 4, `cue pair changed off a bar boundary at bar ${bar}`).toBe(0);
        const valid =
          bar % 16 === 0 ||
          (bar % 16 === 4 && (bar < 64 || bar >= 80)) ||
          bar === 72;
        expect(valid, `cue pair changed at bar ${bar}`).toBe(true);
      }
      previous = cue;
    }
  });

  it("gathers every head toward the wordmark at the converge peak and only then, whatever the look", () => {
    for (const [n, look] of looks.entries()) {
      const start = n * lookWindowMs;
      const peak = rigStateAt(start + 72 * barMs, "show");
      expect(peak.cue.current, look.id).toBe("converge");
      expect(peak.heads.every((head) => head.converge === 1), look.id).toBe(true);
      // The front row's inner heads have gathered further than the outer ones on the way in.
      const early = rigStateAt(start + 66 * barMs, "show").heads;
      expect(early[3]!.converge, look.id).toBeGreaterThan(early[0]!.converge);
      expect(early[4]!.converge, look.id).toBeGreaterThan(early[7]!.converge);
      for (const bars of [0, 30, 63.9, 80, 85, 95.9]) {
        const state = rigStateAt(start + bars * barMs, "show");
        expect(state.heads.every((head) => head.converge === 0), `${look.id} bar ${bars}`).toBe(true);
      }
      const rising = rigStateAt(start + 68 * barMs, "show").heads[0]!.converge;
      expect(rising).toBeCloseTo(0.5, 9);
    }
  });

  it("runs the phrase arc: 0 at the start, a cosine rise over 64 bars, 1 through the converge, a fall to 0 by bar 96", () => {
    for (const n of [0, 3, 5]) {
      const arcAt = (bars: number) => rigStateAt(n * lookWindowMs + bars * barMs, "show").arc;
      expect(arcAt(0)).toBe(0);
      expect(arcAt(32)).toBeCloseTo(0.5, 9);
      let last = 0;
      for (let step = 1; step <= 64 * 4; step += 1) {
        const arc = arcAt(step / 4);
        expect(arc, `bar ${step / 4}`).toBeGreaterThan(last);
        last = arc;
      }
      expect(arcAt(64)).toBe(1);
      for (const bars of [64, 70, 72, 79, 80]) expect(arcAt(bars)).toBe(1);
      expect(arcAt(88)).toBeCloseTo(0.5, 9);
      for (let step = 81 * 4; step < 96 * 4; step += 1) {
        expect(arcAt(step / 4), `bar ${step / 4}`).toBeLessThan(arcAt(step / 4 - 0.25));
      }
      expect(arcAt(95.99)).toBeLessThan(0.001);
      // So it is 0 again as the next look starts.
      expect(rigStateAt((n + 1) * lookWindowMs, "show").arc).toBe(0);
    }
  });

  it("lights 12 heads at the start of a look and 16 at its peak, among heads 0 to 7 from 6 to 8", () => {
    const litAt = (bars: number) => {
      const { heads } = rigStateAt(bars * barMs, "show");
      return { all: heads.filter((head) => head.intensity === 1).length, front: heads.slice(0, 8).filter((head) => head.intensity === 1).length };
    };
    expect(litAt(0)).toEqual({ all: 12, front: 6 });
    // The last pair reaches the arc's peak at bar 64 and finishes its 2-bar fade at bar 66.
    expect(litAt(66)).toEqual({ all: 16, front: 8 });
    expect(litAt(72)).toEqual({ all: 16, front: 8 });
    let last = litAt(0);
    for (let bar = 1; bar <= 66; bar += 1) {
      const lit = litAt(bar);
      expect(lit.all).toBeGreaterThanOrEqual(last.all);
      expect(lit.front).toBeGreaterThanOrEqual(last.front);
      last = lit;
    }
    // On the way down the extra heads leave again, before the rolling dark change begins at bar 88.
    expect(litAt(87.9)).toEqual({ all: 12, front: 6 });
    for (const h of [0, 1, 2, 5, 6, 7, 8, 9, 10, 13, 14, 15]) {
      expect(rigStateAt(0, "show").heads[h]!.intensity, `base head ${h}`).toBe(1);
    }
  });

  it("brings heads in and out only from a bar boundary, over exactly 2 bars on a cosine ease, never a cut", () => {
    const heads = (bars: number) => rigStateAt(bars * barMs, "show").heads.map((head) => head.intensity);
    const step = 1 / 16;
    const samples = Array.from({ length: 88 * 16 + 1 }, (_, k) => heads(k * step));
    for (let h = 0; h < 16; h += 1) {
      let fades = 0;
      for (let k = 0; k < samples.length - 1; k += 1) {
        const value = samples[k]![h]!;
        const nextValue = samples[k + 1]![h]!;
        if ((value !== 0 && value !== 1) || value === nextValue) continue;
        fades += 1;
        // A fade leaves 0 or 1 exactly on a bar boundary...
        expect(k % 16, `head ${h} began to fade at bar ${k * step}`).toBe(0);
        // ...and settles on 0 or 1 exactly 2 bars (32 samples) later, on a cosine ease.
        const direction = Math.sign(nextValue - value);
        for (let j = 1; j <= Math.min(32, samples.length - 1 - k); j += 1) {
          const eased = 0.5 - 0.5 * Math.cos(Math.PI * (j / 32));
          expect(samples[k + j]![h]!, `head ${h} ${j} samples after bar ${k * step}`).toBeCloseTo(
            direction > 0 ? eased : 1 - eased,
            6,
          );
        }
      }
      // Heads 3/4 and 11/12 come and go; the twelve base heads never do.
      if ([3, 4, 11, 12].includes(h)) expect(fades, `joining head ${h}`).toBe(2);
      else expect(fades, `base head ${h}`).toBe(0);
    }
  });

  it("brings the extra heads in as symmetric pairs, in the order 3 and 4, 11 and 12", () => {
    const joinBar = (head: number) => {
      for (let bar = 0; bar <= 70; bar += 1) {
        if (rigStateAt(bar * barMs, "show").heads[head]!.intensity > 0) return bar;
      }
      return Number.NaN;
    };
    expect(joinBar(3)).toBe(joinBar(4));
    expect(joinBar(11)).toBe(joinBar(12));
    expect(joinBar(3)).toBeLessThan(joinBar(11));
  });

  it("has every extra head gone before the rolling dark change brings its row back up", () => {
    for (const [n] of looks.entries()) {
      // Row 0's roll begins at bar 88; the inner pairs finish fading by then.
      for (const bars of [88, 89, 90, 92, 94, 95.5]) {
        const { heads } = rigStateAt(n * lookWindowMs + bars * barMs, "show");
        for (const h of [3, 4, 11, 12]) expect(heads[h]!.intensity, `bar ${bars} head ${h}`).toBe(0);
      }
    }
  });

  it("holds lenses at or above their 0.28 floor across every look's hold, with opening peaks at 0.8", () => {
    for (const [n, look] of looks.entries()) {
      let openingPeak = 0;
      for (let step = 0; step <= 88 * 4; step += 1) {
        const bars = step / 4;
        const state = rigStateAt(n * lookWindowMs + bars * barMs, "show");
        for (const [r, row] of state.rows.entries()) {
          expect(row.level, `${look.id} row ${r} bar ${bars}`).toBe(1);
          for (const lens of row.lenses) {
            expect(lens, `${look.id} row ${r} bar ${bars}`).toBeGreaterThanOrEqual(0.28 - 1e-9);
            expect(lens, `${look.id} row ${r} bar ${bars}`).toBeLessThanOrEqual(1);
            if (bars === 0 && lens > openingPeak) openingPeak = lens;
          }
        }
      }
      expect(openingPeak, `${look.id} opening peak`).toBeGreaterThanOrEqual(0.8 - 1e-9);
    }
  });

  it("opens the haze and brightens the lenses as the arc rises", () => {
    // Bars 0 and 64 sit at the same point of the 16-bar breath and the 8-step chase.
    const start = rigStateAt(0, "show");
    const peak = rigStateAt(64 * barMs, "show");
    expect(peak.haze.density).toBeGreaterThan(start.haze.density * 1.2);
    expect(peak.haze.density).toBeLessThanOrEqual(1);
    for (let r = 0; r < 6; r += 1) {
      peak.rows[r]!.lenses.forEach((level, i) => {
        expect(level).toBeGreaterThan(start.rows[r]!.lenses[i]! * 1.2);
      });
    }
    // The strips and the back wall are not part of the arc.
    expect(peak.strips.level).toBeCloseTo(start.strips.level, 9);
  });

  it("steps the lens chase on bar boundaries, smoothed across each bar", () => {
    const stepValues = [0.35, 0.68, 1];
    // The phrase arc scales the lenses' brightness (x 0.8 at arc 0, x 1 at arc 1); the chase is what is left.
    const levels = (t: number) => {
      const state = rigStateAt(t, "show");
      return state.rows.map((row) => row.lenses.map((lens) => lens / (0.8 + 0.2 * state.arc)));
    };
    for (let bar = 0; bar < 16; bar += 1) {
      const t0 = bar * barMs;
      const start = levels(t0);
      const end = levels(t0 + barMs);
      const samples = Array.from({ length: 21 }, (_, k) => levels(t0 + (barMs * k) / 20));

      start.forEach((lenses, r) => {
        lenses.forEach((value, i) => {
          // At a bar boundary every lens sits exactly on a step of the chase.
          expect(stepValues.some((step) => Math.abs(step - value) < 1e-9), `row ${r} lens ${i}`).toBe(true);
          const dir = Math.sign(end[r]![i]! - value);
          for (let k = 1; k < samples.length; k += 1) {
            const diff = samples[k]![r]![i]! - samples[k - 1]![r]![i]!;
            if (dir === 0) expect(Math.abs(diff)).toBeLessThan(1e-9);
            else expect(diff * dir).toBeGreaterThanOrEqual(-1e-9);
          }
          // Smoothed: no velocity at either boundary.
          const startSpeed = Math.abs(samples[1]![r]![i]! - value) / (barMs / 20);
          const endSpeed = Math.abs(end[r]![i]! - samples[20 - 1]![r]![i]!) / (barMs / 20);
          expect(startSpeed).toBeLessThan(0.0005);
          expect(endSpeed).toBeLessThan(0.0005);
        });
      });
    }
  });

  it("chases the lenses from the front row to the back, one row per bar", () => {
    const rowLevels = (bar: number) => {
      const state = rigStateAt(bar * barMs, "show");
      return state.rows.map((row) => row.lenses.map((lens) => lens / (0.8 + 0.2 * state.arc)));
    };
    for (const bar of [3, 10, 41, 95]) {
      const now = rowLevels(bar);
      const later = rowLevels(bar + 1);
      for (let r = 1; r < 6; r += 1) {
        later[r]!.forEach((level, i) => expect(level).toBeCloseTo(now[r - 1]![i]!, 9));
      }
    }
    // The chase is not flat: over 8 bars a row's lenses rise and fall.
    const front = Array.from({ length: 8 }, (_, bar) => rowLevels(bar)[0]![0]!);
    expect(Math.max(...front) - Math.min(...front)).toBeGreaterThan(0.5);
  });

  it("drifts the near haze over 32 bars and the far haze over 64, at different speeds", () => {
    const drift = (t: number) => rigStateAt(t, "show").haze;
    for (const t of [0, 4_000, 12_345, 40_001]) {
      expect(drift(t + 32 * barMs).nearDrift).toBeCloseTo(drift(t).nearDrift, 9);
      expect(drift(t + 64 * barMs).farDrift).toBeCloseTo(drift(t).farDrift, 9);
    }
    // Half a period in, the near layer is halfway round; the far layer is a quarter round.
    expect(drift(16 * barMs).nearDrift).toBeCloseTo(0.5, 9);
    expect(drift(16 * barMs).farDrift).toBeCloseTo(0.25, 9);
    // The far layer has not repeated after 32 bars.
    expect(drift(32 * barMs).farDrift).toBeCloseTo(0.5, 9);
    for (let t = 0; t < 64 * barMs; t += 997) {
      const { nearDrift, farDrift } = drift(t);
      expect(nearDrift).toBeGreaterThanOrEqual(0);
      expect(nearDrift).toBeLessThan(1);
      expect(farDrift).toBeGreaterThanOrEqual(0);
      expect(farDrift).toBeLessThan(1);
    }
  });

  it("steps the batten chase on bar boundaries, smoothed across each bar", () => {
    const stepValues = [0.35, 0.68, 1];
    const levels = (t: number) => rigStateAt(t, "show").rows.map((row) => row.batten);
    for (let bar = 0; bar < 16; bar += 1) {
      const t0 = bar * barMs;
      const start = levels(t0);
      const end = levels(t0 + barMs);
      const samples = Array.from({ length: 21 }, (_, k) => levels(t0 + (barMs * k) / 20));

      start.forEach((value, r) => {
        // At a bar boundary every batten sits exactly on a step of the chase.
        expect(stepValues.some((step) => Math.abs(step - value) < 1e-9), `row ${r}`).toBe(true);
        const dir = Math.sign(end[r]! - value);
        for (let k = 1; k < samples.length; k += 1) {
          const diff = samples[k]![r]! - samples[k - 1]![r]!;
          if (dir === 0) expect(Math.abs(diff)).toBeLessThan(1e-9);
          else expect(diff * dir).toBeGreaterThanOrEqual(-1e-9);
        }
        // Smoothed: no velocity at either boundary.
        const startSpeed = Math.abs(samples[1]![r]! - value) / (barMs / 20);
        const endSpeed = Math.abs(end[r]! - samples[20 - 1]![r]!) / (barMs / 20);
        expect(startSpeed).toBeLessThan(0.0005);
        expect(endSpeed).toBeLessThan(0.0005);
      });
    }
  });

  it("chases the battens from the front row to the back, one row per bar", () => {
    const rowLevels = (bar: number) => rigStateAt(bar * barMs, "show").rows.map((row) => row.batten);
    for (const bar of [3, 10, 41, 95]) {
      const now = rowLevels(bar);
      const later = rowLevels(bar + 1);
      for (let r = 1; r < 6; r += 1) expect(later[r]).toBe(now[r - 1]);
    }
    // The chase is not flat: over 8 bars a row's batten rises and falls.
    const front = Array.from({ length: 8 }, (_, bar) => rowLevels(bar)[0]!);
    expect(Math.max(...front) - Math.min(...front)).toBeGreaterThan(0.5);
  });

  it("holds every batten fully lit and unchanged across a look under reduce motion, and off under house lights", () => {
    for (const [n] of looks.entries()) {
      const start = n * lookWindowMs;
      for (const t of [start, start + 7_777, start + 172 * second]) {
        expect(rigStateAt(t, "still").rows.map((row) => row.batten)).toEqual(Array(6).fill(1));
        expect(rigStateAt(t, "house").rows.map((row) => row.batten)).toEqual(Array(6).fill(0));
      }
    }
  });
});

describe("tilt wave on screen", () => {
  const degrees = (radians: number) => (radians * 180) / Math.PI;
  const room = computeRoom(standardLayouts[0].viewport, standardLayouts[0].zones);
  const slots = [
    { look: "violet-haze", from: 0 },
    { look: "green-rig", from: 16 },
    { look: "cold", from: 16 },
  ] as const;

  /** How far a head's aimed beam still is from the vanishing point, as a share of how far its program pan is (1 = not swung upstage at all). */
  const toVanish = (placed: { x: number; y: number }) =>
    degrees(Math.atan2(room.vanish.x - placed.x, room.vanish.y - placed.y));
  const remaining = (pan: number, aimed: number, placed: { x: number; y: number }) => {
    const gap = Math.abs(pan - toVanish(placed));
    return gap < 1e-6 ? 1 : Math.abs(aimed - toVanish(placed)) / gap;
  };

  for (const { look, from } of slots) {
    it(`swings every lit beam toward the vanishing point and back as a wave across the heads, in ${look}'s tilt-wave slot`, () => {
      const n = looks.findIndex((candidate) => candidate.id === look);
      expect(cueListFor(look)[from / 16]).toBe("tilt-wave");
      const samples = Array.from({ length: 16 * 20 + 1 }, (_, k) => from + k / 20);
      const states = samples.map((bars) => rigStateAt(n * lookWindowMs + bars * barMs, "show"));
      const holdIndex = samples.indexOf(from + 12);
      const deepest = new Map<number, number>();

      room.heads.forEach((placed) => {
        const h = placed.row * 8 + placed.index;
        if (!states.some((state) => state.heads[h]!.intensity > 0)) return;
        // A beam already within 3° of the vanishing point has no swing to see.
        if (Math.abs(states[holdIndex]!.heads[h]!.pan - toVanish(placed)) <= 3) return;
        const ratios = states.map((state) => {
          const head = state.heads[h]!;
          return remaining(head.pan, aimedPan(head, placed, room), placed);
        });
        // At the swell's deepest, the beam has closed at least 40% of its angle to the vanishing point, and by the slot's end it is back.
        const low = Math.min(...ratios);
        expect(low, `${look} head ${h}`).toBeLessThanOrEqual(0.6);
        expect(ratios.at(-1)!, `${look} head ${h} at the slot's end`).toBeGreaterThanOrEqual(0.9);
        deepest.set(h, samples[ratios.indexOf(low)]!);
      });

      // Every lit beam swings, and as a wave: the front row's left end leads its right end, and the back row follows the front.
      // Early in a look the 12 base heads are lit (the inner pairs join as the arc rises), and two of those already point at the vanishing point.
      expect(deepest.size).toBeGreaterThanOrEqual(10);
      expect(deepest.get(0)!, `${look} left before right`).toBeLessThan(deepest.get(7)!);
      expect(deepest.get(0)!, `${look} front before back`).toBeLessThan(deepest.get(8)!);
      expect(deepest.get(7)!, `${look} front right before back right`).toBeLessThan(deepest.get(15)!);
    });
  }
});

describe("converge meets with the tilt swing on top", () => {
  const pointsAtConvergePoint = (
    heads: ReturnType<typeof rigStateAt>["heads"],
    label: string,
    viewport: (typeof standardLayouts)[number]["viewport"],
    zones: (typeof standardLayouts)[number]["zones"],
  ) => {
    const room = computeRoom(viewport, zones);
    for (const placed of room.heads) {
      const head = heads[placed.row * 8 + placed.index]!;
      const pan = (aimedPan(head, placed, room) * Math.PI) / 180;
      // Walking along the beam from the head down to the converge point's height reaches the converge point.
      const reach = (room.convergePoint.y - placed.y) / Math.cos(pan);
      expect(placed.x + reach * Math.sin(pan), `${label} ${placed.row}/${placed.index}`).toBeCloseTo(room.convergePoint.x, 6);
    }
  };

  it("crosses every beam at the converge point at bar 72 of every look, at each standard width", () => {
    for (const [n, look] of looks.entries()) {
      const { heads } = rigStateAt(n * lookWindowMs + 72 * barMs, "show");
      for (const { label, viewport, zones } of standardLayouts) pointsAtConvergePoint(heads, `${look.id} ${label}`, viewport, zones);
    }
  });

  it("holds that crossing under reduce motion, at every moment of every look and each standard width", () => {
    for (const [n, look] of looks.entries()) {
      for (const bars of [0, 30, 72, 95]) {
        const { heads } = rigStateAt(n * lookWindowMs + bars * barMs, "still");
        for (const { label, viewport, zones } of standardLayouts) pointsAtConvergePoint(heads, `${look.id} bar ${bars} ${label}`, viewport, zones);
      }
    }
  });
});

describe("flash guard (full 18-minute cycle at 60 Hz)", () => {
  it("has no cuts, no 1 s brightness reversals >= 10% of peak, and head speed <= 12°/s, raw and blended", { timeout: 30_000 }, () => {
    const hz = 60;
    const dtMs = 1000 / hz;
    const totalSamples = (cycleMs / 1000) * hz; // 64,800 samples
    const windowSize = hz; // 1 second

    const first = rigStateAt(0, "show");
    // Back wall, haze, the 16 hero heads, 8 lenses per row, strips and battens per row, then the LED wall's level.
    const lensCount = first.rows.reduce((sum, row) => sum + row.lenses.length, 0);
    const fixtureCount =
      2 + first.heads.length + lensCount + first.rows.length * 2 + 1;
    const luminances = Array.from(
      { length: fixtureCount },
      () => new Float64Array(totalSamples),
    );
    const peaks = new Float64Array(fixtureCount);
    const luminanceOf = (color: Oklch) => relativeLuminance(nonNegativeLinear(color));

    let maxHeadPanSpeed = 0;
    let maxHeadTiltSpeed = 0;
    let prevHeads = first.heads;

    // The pan the renderer actually aims, through the renderer's own aiming function: the tilt swing and the converge both applied against the room.
    const rooms = standardLayouts.map(({ label, viewport, zones }) => ({
      label,
      room: computeRoom(viewport, zones),
    }));
    const blendedPans = (heads: typeof first.heads) =>
      rooms.map(({ room }) =>
        room.heads.map((placed) => {
          const head = heads[placed.row * 8 + placed.index]!;
          return aimedPan(head, placed, room);
        }),
      );
    let prevBlended = blendedPans(first.heads);
    let maxBlendedPanSpeed = 0;
    const blendedSpeedOf = (blended: number[][]) => {
      blended.forEach((pans, r) =>
        pans.forEach((pan, h) => {
          const speed = Math.abs(pan - prevBlended[r]![h]!) * hz;
          if (speed > maxBlendedPanSpeed) maxBlendedPanSpeed = speed;
        }),
      );
    };

    for (let s = 0; s < totalSamples; s += 1) {
      const state = rigStateAt(s * dtMs, "show");
      const backWallY = luminanceOf(state.room.backWall);
      const hazeY = luminanceOf(state.room.haze);

      let idx = 0;
      const record = (lum: number) => {
        luminances[idx]![s] = lum;
        if (lum > peaks[idx]!) peaks[idx] = lum;
        idx += 1;
      };

      record(state.room.backWallLevel * backWallY);
      record(state.haze.density * hazeY);
      state.heads.forEach((head, h) => {
        const row = state.rows[Math.floor(h / 8)]!;
        record(head.intensity * luminanceOf(row.colors.beams));
      });
      for (const row of state.rows) {
        for (const lens of row.lenses) record(lens * row.level * luminanceOf(row.colors.lenses));
      }
      for (const row of state.rows) {
        record(state.strips.level * row.level * luminanceOf(row.colors.strips));
        record(row.batten * row.level * luminanceOf(row.colors.battens));
      }
      // The wall's edge: its level per row, in the room's haze, as the renderer lights it.
      record(state.ledWall.level * state.haze.density * hazeY);

      if (s > 0) {
        for (let h = 0; h < state.heads.length; h += 1) {
          const panSpeed = Math.abs(state.heads[h]!.pan - prevHeads[h]!.pan) * hz;
          const tiltSpeed = Math.abs(state.heads[h]!.tilt - prevHeads[h]!.tilt) * hz;
          if (panSpeed > maxHeadPanSpeed) maxHeadPanSpeed = panSpeed;
          if (tiltSpeed > maxHeadTiltSpeed) maxHeadTiltSpeed = tiltSpeed;
        }
      }
      const blended = blendedPans(state.heads);
      if (s > 0) blendedSpeedOf(blended);
      prevBlended = blended;
      prevHeads = state.heads;
    }

    // Also check wraparound from last sample back to sample 0.
    for (let h = 0; h < first.heads.length; h += 1) {
      const panSpeed = Math.abs(first.heads[h]!.pan - prevHeads[h]!.pan) * hz;
      const tiltSpeed = Math.abs(first.heads[h]!.tilt - prevHeads[h]!.tilt) * hz;
      if (panSpeed > maxHeadPanSpeed) maxHeadPanSpeed = panSpeed;
      if (tiltSpeed > maxHeadTiltSpeed) maxHeadTiltSpeed = tiltSpeed;
    }

    blendedSpeedOf(blendedPans(first.heads));

    expect(maxHeadPanSpeed).toBeLessThanOrEqual(12);
    expect(maxHeadTiltSpeed).toBeLessThanOrEqual(12);
    // The tilt swing and the converge move pan only, so tilt is the raw tilt above.
    expect(maxBlendedPanSpeed).toBeLessThanOrEqual(12);

    // Check every fixture for cuts (> 0.01 per sample) and 1 s opposing changes (>= 10% of peak).
    // The first reversal is recorded and asserted once: an expect per window is
    // ~780k calls, which pushed round one's test past the 5 s timeout on CI.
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
