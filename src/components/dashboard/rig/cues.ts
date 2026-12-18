import { headsPerRow, maxRoomHeads, restingTiltDeg } from "./room";
import type { LookId } from "./looks";

/**
 * The hero heads' choreography: five moves, each a pure function of head index
 * and phrase time in bars. Nothing here reads layout, so the converge is only a
 * straight-down sway plus a weight per head; the renderer does the real aim.
 *
 * Head index 0..15: row = floor(i / 8) (0 front, 1 second), k = i % 8 left to
 * right. Pan is degrees from straight down, positive right.
 */
export type CueId = "fan" | "cross" | "tilt-wave" | "rake" | "converge";

export type HeadPose = { pan: number; tilt: number };

export const cosineEase = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t);

const tau = 2 * Math.PI;
/** Every move's period divides 96 bars, so a pose evaluated at bars into a look is continuous across looks and the cycle wrap. */
const cycle = (bars: number, periodBars: number, phase = 0) => tau * (bars / periodBars) + phase;

const rowOf = (head: number) => Math.floor(head / headsPerRow);
const columnOf = (head: number) => head % headsPerRow;
/** -1 (far left) to 1 (far right) across a row. */
const spreadOf = (head: number) => (columnOf(head) - (headsPerRow - 1) / 2) / ((headsPerRow - 1) / 2);
/** Distance of a head from the middle of its row, in head widths. */
const fromCenter = (head: number) => Math.abs(columnOf(head) - (headsPerRow - 1) / 2);
/** A head's row's resting tilt (room.ts): tilt above it swings the beam upstage, so only the tilt wave leans. */
const baseTilt = (head: number) => restingTiltDeg[rowOf(head)]!;

const moves: Record<CueId, (head: number, bars: number) => HeadPose> = {
  // A hand of cards: each row's spread breathes between about 4 and 34 degrees,
  // reaching the middle heads before the outer ones. The 12-bar period stays
  // out of lockstep with the 8-bar batten chase.
  fan: (head, bars) => {
    const spread = 19 + 15 * Math.sin(cycle(bars, 12, 0.55 * fromCenter(head) + 1.3 * rowOf(head)));
    return {
      pan: spreadOf(head) * spread,
      tilt: baseTilt(head) + 3 * Math.sin(cycle(bars, 32, 0.4 * columnOf(head))),
    };
  },
  // The left half sweeps right as the right half sweeps left. Mirror heads share
  // a phase, so the beams cross in an X over the middle of the room.
  cross: (head, bars) => ({
    pan:
      -Math.sign(spreadOf(head)) *
      24 *
      Math.sin(cycle(bars, 16, 0.45 * fromCenter(head) + 0.9 * rowOf(head))),
    tilt: baseTilt(head) + 3 * Math.sin(cycle(bars, 32, 0.5 * fromCenter(head))),
  }),
  // Pan holds a gentle spread while tilt rolls 0 to 30 and back, the back row
  // 3 bars behind the front one and each head a little behind its neighbour.
  "tilt-wave": (head, bars) => ({
    pan: spreadOf(head) * 10,
    tilt: 15 - 15 * Math.cos(cycle(bars - 3 * rowOf(head) - 0.15 * columnOf(head), 16)),
  }),
  // Every head at one angle, the whole set panning slowly, each a hair behind.
  // The shared angle is leaning right at bar 48, where the holds are pinned: straight down
  // would put a front-row beam on the column's gutter edge.
  rake: (head, bars) => ({
    pan: 22 * Math.sin(cycle(bars, 32, -1.1 + 0.025 * columnOf(head) + 0.03 * rowOf(head))),
    tilt: baseTilt(head),
  }),
  // Heads hang near straight down and sway slowly. The renderer's aim does all the gathering.
  converge: (head, bars) => ({
    pan: 2 * Math.sin(cycle(bars, 32, 0.6 * columnOf(head) + rowOf(head))),
    tilt: baseTilt(head) + 2 * Math.sin(cycle(bars, 32, 0.3 * columnOf(head))),
  }),
};

/** One move's pose for one head, at phrase time `bars` (fractional). */
export function cueMove(cue: CueId, head: number, bars: number): HeadPose {
  return moves[cue](head, bars);
}

const slotBars = 16;
const morphBars = 4;
const convergeSlot = 4;
const convergeHalfBars = slotBars / 2;
const lastSlot = 5;
/** The bar where the converge weight peaks at 1: halfway through the converge slot. */
export const convergePeakBars = convergeSlot * slotBars + convergeHalfBars;

/**
 * Four moves in a per-look order for slots 1 to 4; slot 5 (bars 64 to 80) is
 * always the converge, and slot 6 repeats slot 1.
 */
const fourMoveOrders: Record<LookId, readonly [CueId, CueId, CueId, CueId]> = {
  "red-room": ["fan", "cross", "tilt-wave", "rake"],
  "cyan-cut": ["cross", "rake", "fan", "tilt-wave"],
  "violet-haze": ["tilt-wave", "fan", "rake", "cross"],
  "green-rig": ["rake", "tilt-wave", "cross", "fan"],
  "acid-split": ["fan", "rake", "cross", "tilt-wave"],
  cold: ["cross", "tilt-wave", "rake", "fan"],
};

/** The six 16-bar cue slots of a look. */
export function cueListFor(look: LookId): readonly CueId[] {
  const [a, b, c, d] = fourMoveOrders[look];
  return [a, b, c, d, "converge", a];
}

/** How many bars the front row's centre heads gather ahead of the outer ones, and hold past the peak. */
const frontLeadBars = 3;

/**
 * How far one head has gathered toward the converge point: 0 outside bars 64
 * to 80, 1 at bar 72. Heads on the front row lead by up to `frontLeadBars`
 * the closer they hang to the middle, so they arrive first and the outer
 * beams leave the gutters gradually; they also hold 1 that long past the peak.
 * Every other head follows the single 8-bar cosine curve.
 */
export function convergeWeight(head: number, bars: number): number {
  // 0 for the outer pair, rising by one per pair toward the middle pair.
  const innerRank = (headsPerRow - 1) / 2 - fromCenter(head);
  const lead = rowOf(head) === 0 ? (frontLeadBars * innerRank) / (headsPerRow / 2 - 1) : 0;
  if (bars <= convergePeakBars - convergeHalfBars || bars >= convergePeakBars + convergeHalfBars) return 0;
  const risingEnd = convergePeakBars - lead;
  const fallingStart = convergePeakBars + lead;
  if (bars < risingEnd) return cosineEase((bars - (convergePeakBars - convergeHalfBars)) / (convergeHalfBars - lead));
  if (bars <= fallingStart) return 1;
  return 1 - cosineEase((bars - fallingStart) / (convergeHalfBars - lead));
}

export type CuePerformance = {
  /** Which move the heads are leaving (`current`), heading to (`next`), and how far along (`morph`, 0 to 1). */
  cue: { current: CueId; next: CueId; morph: number };
  poses: readonly HeadPose[];
  /** One weight per head, 0 to 1: how far each beam has gathered toward the converge point. */
  converge: readonly number[];
};

/**
 * What the heads do `bars` into a look's 96. Non-converge slots morph from the
 * previous slot's move over their first 4 bars on a cosine ease (with both
 * moves still running) and hold for 12; slot 1 morphs from the previous look's
 * last move. Slot 5 (the converge, bars 64 to 80) morphs over its 8-bar gather
 * into bar 72 alongside `convergeWeight`, then holds for 8.
 */
export function cueAt(look: LookId, previous: LookId, upcoming: LookId, bars: number): CuePerformance {
  const list = cueListFor(look);
  const slot = Math.min(Math.floor(bars / slotBars), lastSlot);
  const into = bars - slot * slotBars;
  const move = list[slot]!;
  const slotMorphBars = slot === convergeSlot ? convergeHalfBars : morphBars;
  const converge = Array.from({ length: maxRoomHeads }, (_, head) => convergeWeight(head, bars));

  if (into < slotMorphBars) {
    const before = slot === 0 ? cueListFor(previous)[lastSlot]! : list[slot - 1]!;
    const ease = cosineEase(into / slotMorphBars);
    return {
      cue: { current: before, next: move, morph: into / slotMorphBars },
      poses: Array.from({ length: maxRoomHeads }, (_, head) => {
        const from = moves[before](head, bars);
        const to = moves[move](head, bars);
        return { pan: from.pan + (to.pan - from.pan) * ease, tilt: from.tilt + (to.tilt - from.tilt) * ease };
      }),
      converge,
    };
  }

  const after = slot === lastSlot ? cueListFor(upcoming)[0]! : list[slot + 1]!;
  return {
    cue: { current: move, next: after, morph: 0 },
    poses: Array.from({ length: maxRoomHeads }, (_, head) => moves[move](head, bars)),
    converge,
  };
}
