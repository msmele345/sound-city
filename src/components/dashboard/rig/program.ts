import { interpolateViaNeutral } from "./color";
import { convergePeakBars, cosineEase, cueAt, cueMove, type CueId, type HeadPose } from "./cues";
import {
  looks,
  workLightColor,
  type FixtureColors,
  type Look,
  type LookId,
  type Oklch,
} from "./looks";
import { headsPerRow, lensesPerRow, maxRoomHeads } from "./room";

/** 128 BPM phrase clock: 1 beat = 468.75 ms, 1 bar = 1.875 s. */
const bpm = 128;
const beatMs = 60_000 / bpm;
const barMs = beatMs * 4;

/** Each look owns 96 bars (3 minutes); the six of them make an 18-minute cycle. */
const lookWindowBars = 96;
const lookWindowMs = barMs * lookWindowBars;
const cycleMs = lookWindowMs * looks.length;

/** The look change fills the last 8 bars of a window. */
const changeBars = 8;
const changeMs = barMs * changeBars;
const changeStartMs = lookWindowMs - changeMs;

/**
 * The rolling dark change. Row k's roll starts `rollStaggerBars` after row
 * k - 1: it falls over 2 bars, holds dark for half a bar, and rises over 2
 * bars. Row 5 ends at bar 95 of the window.
 */
const rollStaggerBars = 0.5;
const rollFallBars = 2;
const rollHoldBars = 0.5;
const rollRiseBars = 2;
const phrase16Ms = barMs * 16;
/** The near haze layer drifts once per 32 bars (60 s), the far layer once per 64 (120 s). Both divide the 1080 s cycle. */
const nearHazePeriodMs = barMs * 32;
const farHazePeriodMs = barMs * 64;

/** House lights: bare truss rows and spines under work light. */
const houseStructureLevel = 0.15;

/** 6 truss rows front to back (phones use the first 4). */
const rowCount = 6;
const zeroLenses: readonly number[] = Array(lensesPerRow).fill(0);
const fullLenses: readonly number[] = Array(lensesPerRow).fill(1);

/** The state always carries every hero head: the front two rows, 8 each. */
const headCount = maxRoomHeads;

/**
 * 8-bar step chase, shared by the lenses and the battens: rises over 2 bars,
 * holds at peak for 1 full bar (1.875 s), falls over 2 bars, and rests for 3
 * bars. Holding at peak and trough keeps brightness reversals well outside any
 * 1 s flash window.
 */
const chaseSteps = [0.35, 0.68, 1, 1, 0.68, 0.35, 0.35, 0.35] as const;

/** Minimum lens gain at arc 0 (gives a 0.28 floor during the hold against the 0.35 chase trough). */
const lensArcFloor = 0.8;

/**
 * One chase level at `barIndex` steps into the table, smoothed with a cosine
 * ease across the bar so the level only changes on bar boundaries.
 */
function chaseLevel(barIndex: number, barEase: number) {
  const stepCount = chaseSteps.length;
  const step = ((barIndex % stepCount) + stepCount) % stepCount;
  const from = chaseSteps[step]!;
  const to = chaseSteps[(step + 1) % stepCount]!;
  return from + (to - from) * barEase;
}

/**
 * The phrase arc, 0 to 1, `bars` into a look's 96: a cosine rise over bars 0 to
 * 64, 1 through the converge (64 to 80), a cosine fall over 80 to 96. It is 0
 * at both ends, so it is continuous across looks.
 */
function phraseArc(bars: number) {
  if (bars < 64) return cosineEase(bars / 64);
  if (bars <= 80) return 1;
  return 1 - cosineEase((bars - 80) / 16);
}

const barInLook = (barIndex: number) =>
  ((barIndex % lookWindowBars) + lookWindowBars) % lookWindowBars;

/** Heads 0, 1, 2, 5, 6, 7 and 8, 9, 10, 13, 14, 15 are always lit when their row is. The inner pairs join as the arc rises. */
const joinPairs = [
  // Every threshold sits above 0.5: arc(88) = 0.5, so each pair finishes leaving by bar 88,
  // before the rolling dark change starts, and no fade fights its row's roll.
  { heads: [3, 4], threshold: 0.75 },
  { heads: [11, 12], threshold: 1 },
] as const;
const joinFadeBars = 2;

/**
 * How lit a joining pair is `bars` into a look: on at a bar boundary when the
 * arc at that bar index reaches its threshold, off when it drops back under.
 * Each change is a 2-bar cosine fade starting on that boundary.
 */
function joinFade(threshold: number, bars: number) {
  const on = (barIndex: number) => phraseArc(barInLook(barIndex)) >= threshold;
  const bar = Math.floor(bars);
  for (const start of [bar, bar - 1]) {
    if (on(start) === on(start - 1)) continue;
    const eased = cosineEase((bars - start) / joinFadeBars);
    return on(start) ? eased : 1 - eased;
  }
  return on(bar) ? 1 : 0;
}

/** Each head's lit share, 0 to 1, before its row's level: 1 for the base heads. */
function joinFades(bars: number): number[] {
  const fades: number[] = Array(headCount).fill(1);
  for (const { heads, threshold } of joinPairs) {
    for (const head of heads) fades[head] = joinFade(threshold, bars);
  }
  return fades;
}

function wrapProgramMs(epochMs: number) {
  return ((epochMs % cycleMs) + cycleMs) % cycleMs;
}

/**
 * The broadcast program's look at a wall-clock time. A pure function of time,
 * so every listener sees the same look at the same moment.
 */
export function lookAt(epochMs: number): Look {
  const programMs = wrapProgramMs(epochMs);
  return looks[Math.floor(programMs / lookWindowMs)]!;
}

/** A dev-only `?<name>=<seconds>` parameter, in seconds: null in production, when absent or unreadable. */
function devSeconds(
  search: string,
  nodeEnv: string | undefined,
  name: string,
): number | null {
  if (nodeEnv === "production") return null;
  const raw = new URLSearchParams(search).get(name);
  if (!raw) return null;
  const seconds = Number(raw);
  if (!Number.isFinite(seconds) || seconds < 0) return null;
  return seconds;
}

/**
 * `?rig-at=<seconds>` pins program time for screenshots. Production builds
 * ignore it.
 */
export function pinnedEpochMs(
  search: string,
  nodeEnv: string | undefined,
): number | null {
  const seconds = devSeconds(search, nodeEnv, "rig-at");
  return seconds === null ? null : seconds * 1000;
}

/**
 * `?rig-play=<seconds>` starts the show at that point of the cycle and keeps it
 * running: the offset to add to the wall clock so program time reads `seconds`
 * at `nowMs`. 0 when absent or unreadable. Production builds ignore it, as they
 * ignore `rig-at`.
 */
export function playOffsetMs(
  search: string,
  nodeEnv: string | undefined,
  nowMs: number,
): number {
  const seconds = devSeconds(search, nodeEnv, "rig-play");
  return seconds === null ? 0 : seconds * 1000 - wrapProgramMs(nowMs);
}

/** `show` is the moving broadcast program; `still` is a lit resting room; `house` is parked. */
export type RigMode = "show" | "still" | "house";

/** One hero head's pose and light. Pan and tilt are in degrees. */
export type HeadState = {
  /** Degrees from straight down; positive points right. */
  pan: number;
  /** Degrees of tilt. */
  tilt: number;
  /** Beam intensity, 0..1, including the head's row level. */
  intensity: number;
  /** 0..1: how far the beam has gathered toward a shared point. */
  converge: number;
};

export type RigRowState = {
  colors: FixtureColors;
  level: number;
  /**
   * 8 lens levels, 0..1, left to right. The row's `level` multiplies them, as
   * it does the strip.
   */
  lenses: readonly number[];
  /**
   * The row's battens' chase level, 0..1, the same on both sides. The row's
   * `level` multiplies it, as it does the strip.
   */
  batten: number;
};

export type RigState = {
  /** `change` runs 0 to 1, linearly, across the last 8 bars of a look's window. */
  look: { current: LookId; next: LookId; change: number };
  /**
   * The hero heads' cue. On non-converge slots, the first 4 bars morph from the
   * previous slot's move (`morph` 0 to 1) and the last 12 hold. The converge
   * slot (bars 64 to 80) morphs over its 8-bar gather into bar 72, alongside
   * `converge`.
   */
  cue: { current: CueId; next: CueId; morph: number };
  /** The phrase arc, 0 to 1: rises over a look's first 64 bars, holds through the converge, falls to the look change. */
  arc: number;
  room: { haze: Oklch; backWall: Oklch; backWallLevel: number };
  /** Front to back, 6 entries; phones use the first 4. */
  rows: readonly RigRowState[];
  /** Work light on bare truss rows and spines (house lights). */
  structure: { level: number; color: Oklch };
  /**
   * Show brightness of the LED strips, 0..1: the 16-bar breath. Each row's
   * strip also takes its row's level.
   */
  strips: { level: number };
  /** 16 hero heads: the front row left to right, then the second row. Phones use the first 8. */
  heads: readonly HeadState[];
  /**
   * The LED wall's level, 0..1. The wall hangs from truss row 1, so in the show
   * it is that row's `level`: it goes dark and returns with the row in the
   * rolling dark change. 1 in the still, 0 in house lights.
   */
  ledWall: { level: number };
  /**
   * Two haze layers, each drifting once around a closed path: `nearDrift` over
   * 32 bars and `farDrift` over 64, both 0 to 1 of a turn.
   */
  haze: { density: number; nearDrift: number; farDrift: number };
};

/** The truss row the LED wall hangs from: the second row from the front. */
const ledWallRow = 1;

/** The truss row whose beams take a look's `secondRowBeams`: the second hero row. */
const secondHeroRow = 1;

/** What one truss row's fixtures show in a look: its fixture colors, with the second hero row's own beams if the look has them. */
function rowFixtures(look: Look, row: number): FixtureColors {
  if (row !== secondHeroRow || !look.secondRowBeams) return look.fixtures;
  return { ...look.fixtures, beams: look.secondRowBeams };
}

function makeRows(
  look: Look,
  level: number,
  lenses: readonly number[],
  batten: number,
): RigRowState[] {
  return Array.from({ length: rowCount }, (_, row) => ({
    colors: rowFixtures(look, row),
    level,
    lenses,
    batten,
  }));
}

/**
 * One row's level in the rolling dark change, and whether it has taken the new
 * look's colors yet. `sinceWindowMs` is time into the look's window. Colors
 * swap in the middle of the dark hold, while the level is exactly 0.
 */
function rollOf(row: number, sinceWindowMs: number) {
  const startMs = (lookWindowBars - changeBars + row * rollStaggerBars) * barMs;
  const fallMs = rollFallBars * barMs;
  const holdEndMs = fallMs + rollHoldBars * barMs;
  const endMs = holdEndMs + rollRiseBars * barMs;
  const sinceRollMs = sinceWindowMs - startMs;
  if (sinceRollMs < 0) return { level: 1, isNew: false };
  if (sinceRollMs < fallMs) {
    return { level: 1 - cosineEase(sinceRollMs / fallMs), isNew: false };
  }
  const isNew = sinceRollMs >= fallMs + (rollHoldBars * barMs) / 2;
  if (sinceRollMs < holdEndMs) return { level: 0, isNew };
  if (sinceRollMs < endMs) {
    return { level: cosineEase((sinceRollMs - holdEndMs) / (endMs - holdEndMs)), isNew };
  }
  return { level: 1, isNew: true };
}

function makeRollingRows(
  current: Look,
  next: Look,
  sinceWindowMs: number,
  chase: (row: number) => number,
  lensGain: number,
): RigRowState[] {
  return Array.from({ length: rowCount }, (_, row) => {
    const { level, isNew } = rollOf(row, sinceWindowMs);
    const rowChase = chase(row);
    return {
      colors: rowFixtures(isNew ? next : current, row),
      level,
      lenses: Array(lensesPerRow).fill(rowChase * lensGain),
      batten: rowChase,
    };
  });
}

/** Every head at its pose, lit to `intensityOf(headIndex)` and gathered to `convergeOf(headIndex)`. */
function makeHeads(
  poses: readonly HeadPose[],
  intensityOf: (index: number) => number,
  convergeOf: (index: number) => number,
): HeadState[] {
  return poses.map((pose, index) => ({
    pan: pose.pan,
    tilt: pose.tilt,
    intensity: intensityOf(index),
    converge: convergeOf(index),
  }));
}

/** The converge move at its peak: the pose of the still and house rigs. */
const convergePoses: readonly HeadPose[] = Array.from({ length: headCount }, (_, head) =>
  cueMove("converge", head, convergePeakBars),
);
const stillCue = { current: "converge", next: "converge", morph: 0 } as const;

/**
 * What the rig shows at a wall-clock time. Pure: the same time and mode give
 * the same state, and `t` matches `t + 1080 s`.
 */
export function rigStateAt(epochMs: number, mode: RigMode): RigState {
  const programMs = wrapProgramMs(epochMs);
  const lookIndex = Math.floor(programMs / lookWindowMs);
  const current = looks[lookIndex]!;
  const next = looks[(lookIndex + 1) % looks.length]!;
  const previous = looks[(lookIndex - 1 + looks.length) % looks.length]!;

  if (mode === "still") {
    return {
      look: { current: current.id, next: next.id, change: 0 },
      cue: stillCue,
      arc: 1,
      room: { ...current.room, backWallLevel: 1 },
      rows: makeRows(current, 1, fullLenses, 1),
      structure: { level: 0, color: workLightColor },
      strips: { level: 1 },
      heads: makeHeads(convergePoses, () => 1, () => 1),
      ledWall: { level: 1 },
      haze: { density: 1, nearDrift: 0, farDrift: 0 },
    };
  }

  if (mode === "house") {
    return {
      look: { current: current.id, next: next.id, change: 0 },
      cue: stillCue,
      arc: 0,
      room: { ...current.room, backWallLevel: 0 },
      rows: makeRows(current, 0, zeroLenses, 0),
      structure: { level: houseStructureLevel, color: workLightColor },
      strips: { level: 0 },
      heads: makeHeads(convergePoses, () => 0, () => 1),
      ledWall: { level: 0 },
      haze: { density: 0, nearDrift: 0, farDrift: 0 },
    };
  }

  const windowMs = programMs % lookWindowMs;
  const change = windowMs < changeStartMs ? 0 : (windowMs - changeStartMs) / changeMs;
  const roomMix = cosineEase(change);
  // Row k trails row k - 1 by one step, so the peak travels front to back one
  // row per bar, along the lenses and the battens.
  const barIndex = Math.floor(programMs / barMs);
  const barEase = cosineEase((programMs % barMs) / barMs);
  const bars = windowMs / barMs;
  const arc = phraseArc(bars);
  // The arc scales the lenses' brightness; the chase steps ride on top of it.
  const rows = makeRollingRows(
    current,
    next,
    windowMs,
    (row) => chaseLevel(barIndex - row, barEase),
    lensArcFloor + (1 - lensArcFloor) * arc,
  );
  const performance = cueAt(current.id, previous.id, next.id, bars);
  const joins = joinFades(bars);
  const room = {
    haze: interpolateViaNeutral(current.room.haze, next.room.haze, roomMix),
    backWall: interpolateViaNeutral(current.room.backWall, next.room.backWall, roomMix),
  };

  const phase16 = (programMs % phrase16Ms) / phrase16Ms;
  const breath16 = 0.5 - 0.5 * Math.cos(2 * Math.PI * phase16);

  return {
    look: { current: current.id, next: next.id, change },
    cue: performance.cue,
    arc,
    room: { ...room, backWallLevel: 0.86 + 0.14 * breath16 },
    rows,
    structure: { level: 0, color: workLightColor },
    strips: { level: 0.65 + 0.35 * breath16 },
    // A head goes dark with its row in the rolling dark change.
    heads: makeHeads(
      performance.poses,
      (index) => joins[index]! * rows[Math.floor(index / headsPerRow)]!.level,
      (index) => performance.converge[index]!,
    ),
    // The wall hangs from row 1, so it goes dark and returns with it.
    ledWall: { level: rows[ledWallRow]!.level },
    haze: {
      density: (0.86 + 0.14 * breath16) * (0.8 + 0.2 * arc),
      nearDrift: (programMs % nearHazePeriodMs) / nearHazePeriodMs,
      farDrift: (programMs % farHazePeriodMs) / farHazePeriodMs,
    },
  };
}

/**
 * Combine show and house light levels linearly so transitions between dark
 * room, show, and house lights stay strictly monotonic with no overshoot or dip.
 */
export function mixWithHouse(
  show: RigState,
  house: RigState,
  showWeight: number,
  houseWeight = 1 - showWeight,
): RigState {
  const sw = Math.min(1, Math.max(0, showWeight));
  const hw = Math.min(1, Math.max(0, houseWeight));
  if (sw === 0 && hw === 1) return house;
  if (sw === 1 && hw === 0) return show;
  return {
    look: show.look,
    cue: show.cue,
    arc: show.arc,
    room: {
      haze: show.room.haze,
      backWall: show.room.backWall,
      backWallLevel: show.room.backWallLevel * sw,
    },
    // Scale row.level by sw once; fixture-level multipliers (strips, lenses,
    // batten) stay unscaled so combined output scales linearly in sw.
    rows: show.rows.map((row) => ({
      ...row,
      level: row.level * sw,
    })),
    structure: {
      color: house.structure.color,
      level: show.structure.level * sw + house.structure.level * hw,
    },
    strips: {
      level: sw > 0 ? show.strips.level : house.strips.level,
    },
    heads: show.heads.map((head) => ({ ...head, intensity: head.intensity * sw })),
    ledWall: { level: show.ledWall.level * sw },
    haze: { ...show.haze, density: show.haze.density * sw },
  };
}
