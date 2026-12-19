import { convergeWeight, cueAt, cueListFor, cueMove, type CueId } from "./cues";
import { looks, type LookId } from "./looks";

const lookIds = looks.map((look) => look.id);
const barSamples = (from: number, to: number, step: number) =>
  Array.from({ length: Math.round((to - from) / step) + 1 }, (_, k) => from + k * step);
const panOf = (cue: CueId, head: number, bars: number) => cueMove(cue, head, bars).pan;
const tiltOf = (cue: CueId, head: number, bars: number) => cueMove(cue, head, bars).tilt;
const range = (values: readonly number[]) => Math.max(...values) - Math.min(...values);

describe("the five moves", () => {
  it("fan opens and closes each row like a hand of cards", () => {
    for (const row of [0, 1]) {
      const left = row * 8;
      const right = row * 8 + 7;
      const spreads = barSamples(0, 16, 0.25).map(
        (bars) => panOf("fan", right, bars) - panOf("fan", left, bars),
      );
      // Left heads point left and right heads point right, always.
      expect(Math.min(...spreads), `row ${row}`).toBeGreaterThan(0);
      // The row opens wide and closes narrow, and the wide hand is several times the narrow one.
      expect(Math.max(...spreads), `row ${row}`).toBeGreaterThan(2 * Math.min(...spreads));
      expect(Math.max(...spreads) - Math.min(...spreads), `row ${row}`).toBeGreaterThan(25);
    }
  });

  it("cross sweeps the left half right and the right half left, so the beams swap sides", () => {
    for (const row of [0, 1]) {
      for (const k of [0, 1, 2, 3]) {
        const left = row * 8 + k;
        const right = row * 8 + 7 - k;
        let leftEndsRight = false;
        let rightEndsLeft = false;
        for (const bars of barSamples(0, 32, 0.25)) {
          const dLeft = panOf("cross", left, bars + 0.25) - panOf("cross", left, bars);
          const dRight = panOf("cross", right, bars + 0.25) - panOf("cross", right, bars);
          // Mirror heads always move in opposite directions.
          expect(Math.sign(dLeft) * Math.sign(dRight), `heads ${left}/${right} at ${bars}`).toBeLessThanOrEqual(0);
          if (panOf("cross", left, bars) > 5) leftEndsRight = true;
          if (panOf("cross", right, bars) < -5) rightEndsLeft = true;
        }
        expect(leftEndsRight, `head ${left} crosses over the center`).toBe(true);
        expect(rightEndsLeft, `head ${right} crosses over the center`).toBe(true);
      }
    }
  });

  it("tilt wave rolls the tilt from the front row to the back, a small offset per head", () => {
    const peakBar = (head: number) => {
      const samples = barSamples(0, 15.75, 0.25);
      const tilts = samples.map((bars) => tiltOf("tilt-wave", head, bars));
      return samples[tilts.indexOf(Math.max(...tilts))]!;
    };
    for (let k = 0; k < 8; k += 1) {
      expect(peakBar(8 + k), `column ${k}`).toBeGreaterThan(peakBar(k));
    }
    const tilts = barSamples(0, 16, 0.25).map((bars) => tiltOf("tilt-wave", 0, bars));
    expect(Math.min(...tilts)).toBeLessThan(2);
    expect(Math.max(...tilts)).toBeGreaterThan(25);
    expect(Math.max(...tilts)).toBeLessThan(35);
  });

  it("parallel rake points every head at nearly one angle while the set pans slowly", () => {
    const bars = barSamples(0, 32, 0.5);
    const centers = bars.map((b) => {
      const pans = Array.from({ length: 16 }, (_, head) => panOf("rake", head, b));
      expect(range(pans), `spread at bar ${b}`).toBeLessThan(6);
      return pans.reduce((sum, pan) => sum + pan, 0) / pans.length;
    });
    // The shared angle itself sweeps left and right of center.
    expect(Math.min(...centers)).toBeLessThan(-15);
    expect(Math.max(...centers)).toBeGreaterThan(15);
  });

  it("converge hangs every head near straight down with only a slow sway", () => {
    for (let head = 0; head < 16; head += 1) {
      const pans = barSamples(0, 96, 0.5).map((bars) => panOf("converge", head, bars));
      expect(Math.max(...pans.map(Math.abs)), `head ${head}`).toBeLessThanOrEqual(3);
    }
  });

  it("gives every head its own phase in every move but the rake, so no row moves in lockstep", () => {
    const moves: CueId[] = ["fan", "cross", "tilt-wave", "converge"];
    for (const cue of moves) {
      for (const row of [0, 1]) {
        // How far each head has moved from bar 0 to bar 5: a lockstep row would all move alike.
        const moved = Array.from({ length: 8 }, (_, k) => {
          const head = row * 8 + k;
          const from = cueMove(cue, head, 0);
          const to = cueMove(cue, head, 5);
          return Math.hypot(to.pan - from.pan, to.tilt - from.tilt);
        });
        expect(range(moved), `${cue} row ${row}`).toBeGreaterThan(1);
      }
    }
  });

  it("repeats every move with a period that divides 96 bars, so it stays continuous across looks and the cycle wrap", () => {
    const cues: CueId[] = ["fan", "cross", "tilt-wave", "rake", "converge"];
    for (const cue of cues) {
      for (let head = 0; head < 16; head += 1) {
        for (const bars of [0, 3.3, 17.5, 40.1]) {
          const here = cueMove(cue, head, bars);
          const wrapped = cueMove(cue, head, bars + 96);
          expect(wrapped.pan, `${cue} head ${head}`).toBeCloseTo(here.pan, 9);
          expect(wrapped.tilt, `${cue} head ${head}`).toBeCloseTo(here.tilt, 9);
        }
      }
    }
  });

  it("keeps each move's own pan and tilt at or under 6°/s", () => {
    const barSeconds = 1.875;
    const cues: CueId[] = ["fan", "cross", "tilt-wave", "rake", "converge"];
    for (const cue of cues) {
      for (let head = 0; head < 16; head += 1) {
        for (const bars of barSamples(0, 96, 0.25)) {
          const a = cueMove(cue, head, bars);
          const b = cueMove(cue, head, bars + 0.25);
          const dt = 0.25 * barSeconds;
          expect(Math.abs(b.pan - a.pan) / dt, `${cue} head ${head} pan`).toBeLessThanOrEqual(6);
          expect(Math.abs(b.tilt - a.tilt) / dt, `${cue} head ${head} tilt`).toBeLessThanOrEqual(6);
        }
      }
    }
  });

  it("runs fan and cross around 5°/s at their peak pan speed", () => {
    const barSeconds = 1.875;
    const stepBars = 0.05;
    const dt = stepBars * barSeconds;
    for (const cue of ["fan", "cross"] as const) {
      let peak = 0;
      for (let head = 0; head < 16; head += 1) {
        for (const bars of barSamples(0, 96, stepBars)) {
          const speed = Math.abs(panOf(cue, head, bars + stepBars) - panOf(cue, head, bars)) / dt;
          if (speed > peak) peak = speed;
        }
      }
      expect(peak, `${cue} peak pan speed`).toBeGreaterThanOrEqual(4);
      expect(peak, `${cue} peak pan speed`).toBeLessThanOrEqual(6);
    }
  });
});

describe("the cue list", () => {
  it("holds 6 slots per look: four moves in a per-look order, the converge in slot 5, and slot 1 again to close", () => {
    const fourMoves: CueId[] = ["fan", "cross", "tilt-wave", "rake"];
    for (const id of lookIds) {
      const list = cueListFor(id);
      expect(list, id).toHaveLength(6);
      expect(list[4], id).toBe("converge");
      expect([...list.slice(0, 4)].sort(), id).toEqual([...fourMoves].sort());
      expect(list[5], id).toBe(list[0]);
    }
  });

  it("orders the moves differently in every look, and starts neighbouring looks on different moves", () => {
    const orders = lookIds.map((id) => cueListFor(id).join(","));
    expect(new Set(orders).size).toBe(6);
    lookIds.forEach((id, n) => {
      const next = lookIds[(n + 1) % lookIds.length]!;
      expect(cueListFor(next)[0], `${id} into ${next}`).not.toBe(cueListFor(id)[0]);
    });
  });
});

describe("cues in a look's 96 bars", () => {
  const look: LookId = "violet-haze";
  const previous: LookId = "cyan-cut";
  const upcoming: LookId = "green-rig";
  const at = (bars: number) => cueAt(look, previous, upcoming, bars);

  it("runs slot n on bars 16n to 16n + 16, and the converge always on bars 64 to 80", () => {
    const list = cueListFor(look);
    for (const slot of [0, 1, 2, 3, 5]) {
      for (const offset of [4, 8, 9.5, 15.75]) {
        expect(at(slot * 16 + offset).cue.current, `slot ${slot} + ${offset}`).toBe(list[slot]);
      }
    }
    for (const bars of [64, 70, 71.99]) expect(at(bars).cue.next).toBe("converge");
    for (const bars of [72, 76, 79.99]) expect(at(bars).cue.current).toBe("converge");
  });

  it("morphs from the previous slot over 4 bars (8 for the converge), linearly, then holds the slot's move", () => {
    const list = cueListFor(look);
    const previousList = cueListFor(previous);
    for (let slot = 0; slot < 6; slot += 1) {
      const start = slot * 16;
      const morphLen = slot === 4 ? 8 : 4;
      const before = slot === 0 ? previousList[5]! : list[slot - 1]!;
      expect(at(start).cue).toEqual({ current: before, next: list[slot], morph: 0 });
      expect(at(start + morphLen / 4).cue.morph).toBeCloseTo(0.25, 9);
      expect(at(start + morphLen / 2).cue).toEqual({ current: before, next: list[slot], morph: 0.5 });
      const upcomingMove = slot === 5 ? cueListFor(upcoming)[0] : list[slot + 1];
      expect(at(start + morphLen).cue).toEqual({ current: list[slot], next: upcomingMove, morph: 0 });
      expect(at(start + 15.99).cue).toEqual({ current: list[slot], next: upcomingMove, morph: 0 });
    }
  });

  it("changes cue or morph's cues only on bar boundaries: at slot starts, 4 bars into non-converge slots, and at bar 72", () => {
    let previousCue = at(0).cue;
    for (const bars of barSamples(0.25, 95.75, 0.25)) {
      const cue = at(bars).cue;
      if (cue.current !== previousCue.current || cue.next !== previousCue.next) {
        const valid =
          bars % 16 === 0 ||
          (bars % 16 === 4 && (bars < 64 || bars >= 80)) ||
          bars === 72;
        expect(valid, `cues changed at bar ${bars}`).toBe(true);
      }
      previousCue = cue;
    }
  });

  it("morphs strictly inside each slot's morph window (4 bars, or 8 for the converge) and sits at 0 outside it", () => {
    for (let slot = 0; slot < 6; slot += 1) {
      const start = slot * 16;
      const morphLen = slot === 4 ? 8 : 4;
      expect(at(start).cue.morph).toBe(0);
      expect(at(start + morphLen).cue.morph).toBe(0);
      for (const offset of [0.25, morphLen / 4, morphLen / 2, morphLen - 0.25]) {
        const morph = at(start + offset).cue.morph;
        expect(morph, `slot ${slot} + ${offset}`).toBeGreaterThan(0);
        expect(morph, `slot ${slot} + ${offset}`).toBeLessThan(1);
      }
      for (const offset of [morphLen + 0.25, 12, 15.75]) {
        expect(at(start + offset).cue.morph, `slot ${slot} + ${offset}`).toBe(0);
      }
    }
  });

  it("eases the pose on a cosine curve from the previous move to the slot's move, both still moving", () => {
    const list = cueListFor(look);
    const bars = 18; // 2 bars into slot 1: halfway through the 4-bar morph, cosine ease 0.5
    const from = cueMove(list[0]!, 3, bars);
    const to = cueMove(list[1]!, 3, bars);
    const pose = at(bars).poses[3]!;
    expect(pose.pan).toBeCloseTo((from.pan + to.pan) / 2, 9);
    expect(pose.tilt).toBeCloseTo((from.tilt + to.tilt) / 2, 9);
    // 1 bar into slot 1: cosine ease at 0.25, distinguishing it from linear blending.
    const quarterBars = 17;
    const quarterEase = 0.5 - 0.5 * Math.cos(Math.PI * 0.25);
    const qFrom = cueMove(list[0]!, 3, quarterBars);
    const qTo = cueMove(list[1]!, 3, quarterBars);
    const qPose = at(quarterBars).poses[3]!;
    expect(qPose.pan).toBeCloseTo(qFrom.pan + (qTo.pan - qFrom.pan) * quarterEase, 9);
    expect(qPose.tilt).toBeCloseTo(qFrom.tilt + (qTo.tilt - qFrom.tilt) * quarterEase, 9);
    // From bar 4 onward the pose is the slot's move alone.
    expect(at(20).poses[3]).toEqual(cueMove(list[1]!, 3, 20));
    expect(at(30).poses[3]).toEqual(cueMove(list[1]!, 3, 30));
  });

  it("continues the previous look's last move across the look boundary", () => {
    // The previous look's slot 6 repeats its slot 1, which is periodic over 96 bars,
    // so the pose at bar 0 equals the previous look at bar 96.
    const endOfPrevious = cueAt(previous, "red-room", look, 96 - 1e-9).poses;
    const startOfLook = at(0).poses;
    startOfLook.forEach((pose, head) => {
      expect(pose.pan, `head ${head}`).toBeCloseTo(endOfPrevious[head]!.pan, 6);
      expect(pose.tilt, `head ${head}`).toBeCloseTo(endOfPrevious[head]!.tilt, 6);
    });
  });

  it("weights every head's converge 0 outside bars 64 to 80 and 1 at bar 72, one weight per head", () => {
    expect(at(72).converge).toHaveLength(16);
    expect(at(10).converge).toHaveLength(16);
    for (let head = 0; head < 16; head += 1) {
      for (const bars of [0, 30, 63.99, 64, 80, 80.01, 95.9]) {
        expect(at(bars).converge[head], `head ${head} bar ${bars}`).toBe(0);
      }
      expect(at(72).converge[head], `head ${head}`).toBe(1);
    }
  });

  it("gathers the front row's inner heads first: they hold 1 at bar 69 while the outer heads are still rising", () => {
    const weights = at(69).converge;
    expect(weights[3]).toBe(1);
    expect(weights[4]).toBe(1);
    expect(weights[0]).toBeLessThan(1);
    expect(weights[7]).toBeLessThan(1);
    // Heads in between lead by 2 and 1 bars: ahead of the outer heads, behind the inner ones.
    expect(weights[2]).toBeGreaterThan(weights[1]!);
    expect(weights[1]).toBeGreaterThan(weights[0]!);
    expect(weights[3]).toBeGreaterThanOrEqual(weights[2]!);
  });

  it("lets the outer front heads and every second-row head follow the single 8-bar curve", () => {
    for (const head of [0, 7, 8, 9, 10, 11, 12, 13, 14, 15]) {
      expect(at(68).converge[head], `head ${head} bar 68`).toBeCloseTo(0.5, 9);
      expect(at(76).converge[head], `head ${head} bar 76`).toBeCloseTo(0.5, 9);
    }
  });

  it("gives mirror heads the same weight at any time", () => {
    for (const bars of barSamples(62, 82, 0.25)) {
      const weights = at(bars).converge;
      for (const row of [0, 1]) {
        for (let k = 0; k < 4; k += 1) {
          expect(weights[row * 8 + k], `bar ${bars} heads ${k}/${7 - k} row ${row}`).toBe(
            weights[row * 8 + 7 - k],
          );
        }
      }
    }
  });

  it("never lets a head's weight fall while rising (64 to 72) or rise while falling (72 to 80)", () => {
    for (let head = 0; head < 16; head += 1) {
      let last = 0;
      for (const bars of barSamples(64, 72, 0.25)) {
        const weight = convergeWeight(head, bars);
        expect(weight, `head ${head} bar ${bars}`).toBeGreaterThanOrEqual(last);
        last = weight;
      }
      for (const bars of barSamples(72, 80, 0.25)) {
        const weight = convergeWeight(head, bars);
        expect(weight, `head ${head} bar ${bars}`).toBeLessThanOrEqual(last);
        last = weight;
      }
    }
  });

  it("holds the inner heads at 1 from 3 bars before the peak to 3 bars after, and no longer than the 8-bar curve allows", () => {
    for (const bars of barSamples(69, 75, 0.5)) expect(convergeWeight(3, bars), `bar ${bars}`).toBe(1);
    expect(convergeWeight(3, 68.5)).toBeLessThan(1);
    expect(convergeWeight(3, 75.5)).toBeLessThan(1);
    expect(convergeWeight(3, 64)).toBe(0);
    expect(convergeWeight(3, 80)).toBe(0);
  });
});
