import { interpolateViaNeutral, nonNegativeLinear, relativeLuminance } from "./color";
import { looks, type Oklch } from "./looks";
import { lookAt, mixWithHouse, pinnedEpochMs, rigStateAt, type RigRowState } from "./program";

const second = 1000;
const minute = 60 * second;
const barMs = 1875; // 128 BPM, 4 beats per bar
const phrase8Ms = 8 * barMs; // 15 s
const phrase16Ms = 16 * barMs; // 30 s
const lookWindowMs = 3 * minute; // 96 bars
const cycleMs = 18 * minute; // 1080 s
const fixtureRoles = ["strips", "battens", "beams", "lenses"] as const;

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
      for (const row of atStart.rows) {
        expect(row.colors).toEqual(look.fixtures);
        expect(row.level).toBe(1);
      }
      expect(atStart.structure.level).toBe(0);
      expect(atStart.strips.level).toBe(1);
      for (const row of atStart.rows) expect(row.batten).toBe(1);
      expect(atStart.heads).toHaveLength(16);
      for (const head of atStart.heads) {
        expect(head.intensity).toBe(1);
        expect(head.converge).toBe(0);
      }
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
      expect(state.rows.every((row) => row.lenses.every((lens) => lens === 0))).toBe(true);
      expect(state.haze).toEqual({ density: 0, nearDrift: 0, farDrift: 0 });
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
      for (const row of midHold.rows) {
        expect(row.colors).toEqual(current.fixtures);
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
    expect(row0(87)).toEqual(old.fixtures);
    expect(row0(90.2)).toEqual(old.fixtures);
    expect(row0(90.4)).toEqual(next.fixtures);
    expect(row0(95)).toEqual(next.fixtures);
    expect(row0(95.99)).toEqual(next.fixtures);
    // The back row is still on the old look while the front row has finished.
    const back = (barsIn: number) => rigStateAt(barsIn * barMs, "show").rows[5]!.colors;
    expect(back(92)).toEqual(old.fixtures);
    expect(back(92.7)).toEqual(old.fixtures);
    expect(back(92.8)).toEqual(next.fixtures);
    expect(back(94)).toEqual(next.fixtures);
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
            const isOld = sameColor(color, old.fixtures[role]);
            const isNew = sameColor(color, next.fixtures[role]);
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
    state.heads.slice(8).forEach((head, i) => {
      expect(head.intensity, `head ${8 + i}`).toBe(state.rows[1]!.level);
    });

    const before = rigStateAt(87 * barMs, "show");
    expect(before.heads.every((head) => head.intensity === 1)).toBe(true);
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
    const { heads } = rigStateAt(0, "show");
    expect(heads).toHaveLength(16);
    for (const head of heads) {
      expect(Object.keys(head).sort()).toEqual(["converge", "intensity", "pan", "tilt"]);
      expect(head.converge).toBe(0);
    }
    // Poses differ from head to head: across the front row the pans all differ,
    // and the second row is tilted differently from the front one.
    expect(new Set(heads.slice(0, 8).map((head) => head.pan)).size).toBe(8);
    expect(new Set(heads.slice(8).map((head) => head.pan)).size).toBe(8);
    expect(heads[8]!.tilt).not.toBe(heads[0]!.tilt);
    // The front row fans outward (left heads point left, right heads point right);
    // the second row crosses inward.
    expect(heads[0]!.pan).toBeLessThan(0);
    expect(heads[7]!.pan).toBeGreaterThan(0);
    expect(heads[8]!.pan).toBeGreaterThan(0);
    expect(heads[15]!.pan).toBeLessThan(0);
  });

  it("holds every head's pose fixed across the whole cycle, apart from its intensity", () => {
    const poseOf = (t: number) =>
      rigStateAt(t, "show").heads.map(({ pan, tilt, converge }) => ({ pan, tilt, converge }));
    const first = poseOf(0);
    for (let t = 0; t < cycleMs; t += 7_321) expect(poseOf(t)).toEqual(first);
  });

  it("steps the lens chase on bar boundaries, smoothed across each bar", () => {
    const stepValues = [0.35, 0.68, 1];
    const levels = (t: number) => rigStateAt(t, "show").rows.map((row) => row.lenses);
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
    const rowLevels = (bar: number) => rigStateAt(bar * barMs, "show").rows.map((row) => row.lenses);
    for (const bar of [3, 10, 41, 95]) {
      const now = rowLevels(bar);
      const later = rowLevels(bar + 1);
      for (let r = 1; r < 6; r += 1) expect(later[r]).toEqual(now[r - 1]);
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

describe("flash guard (full 18-minute cycle at 60 Hz)", () => {
  it("has no cuts, no 1 s brightness reversals >= 10% of peak, and head speed <= 12°/s", { timeout: 30_000 }, () => {
    const hz = 60;
    const dtMs = 1000 / hz;
    const totalSamples = (cycleMs / 1000) * hz; // 64,800 samples
    const windowSize = hz; // 1 second

    const first = rigStateAt(0, "show");
    // Back wall, haze, the 16 hero heads, 8 lenses per row, then strips and battens per row.
    const lensCount = first.rows.reduce((sum, row) => sum + row.lenses.length, 0);
    const fixtureCount =
      2 + first.heads.length + lensCount + first.rows.length * 2;
    const luminances = Array.from(
      { length: fixtureCount },
      () => new Float64Array(totalSamples),
    );
    const peaks = new Float64Array(fixtureCount);
    const luminanceOf = (color: Oklch) => relativeLuminance(nonNegativeLinear(color));

    let maxHeadPanSpeed = 0;
    let maxHeadTiltSpeed = 0;
    let prevHeads = first.heads;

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

      if (s > 0) {
        for (let h = 0; h < state.heads.length; h += 1) {
          const panSpeed = Math.abs(state.heads[h]!.pan - prevHeads[h]!.pan) * hz;
          const tiltSpeed = Math.abs(state.heads[h]!.tilt - prevHeads[h]!.tilt) * hz;
          if (panSpeed > maxHeadPanSpeed) maxHeadPanSpeed = panSpeed;
          if (tiltSpeed > maxHeadTiltSpeed) maxHeadTiltSpeed = tiltSpeed;
        }
      }
      prevHeads = state.heads;
    }

    // Also check wraparound from last sample back to sample 0.
    for (let h = 0; h < first.heads.length; h += 1) {
      const panSpeed = Math.abs(first.heads[h]!.pan - prevHeads[h]!.pan) * hz;
      const tiltSpeed = Math.abs(first.heads[h]!.tilt - prevHeads[h]!.tilt) * hz;
      if (panSpeed > maxHeadPanSpeed) maxHeadPanSpeed = panSpeed;
      if (tiltSpeed > maxHeadTiltSpeed) maxHeadTiltSpeed = tiltSpeed;
    }

    expect(maxHeadPanSpeed).toBeLessThanOrEqual(12);
    expect(maxHeadTiltSpeed).toBeLessThanOrEqual(12);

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
