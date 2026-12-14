import { interpolateViaNeutral } from "./color";
import {
  looks,
  workLightColor,
  type FixtureColors,
  type Look,
  type LookId,
  type Oklch,
} from "./looks";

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
const phrase8Ms = barMs * 8;
const phrase16Ms = barMs * 16;
const hazeDriftPeriodMs = barMs * 32; // 60 s, divides the 1080 s cycle 18 times

/** House lights: bare truss rows and spines under work light. */
const houseStructureLevel = 0.15;

/** 6 truss rows front to back (phones use the first 4), 8 lenses per row. */
const rowCount = 6;
const zeroLenses: readonly number[] = [0, 0, 0, 0, 0, 0, 0, 0];

/** 4 bars per side (outer to inner), symmetrical left and right. */
const barsPerSide = 4;
/**
 * 8-bar step chase per LED bar: rises over 2 bars, holds at peak for 1 full bar
 * (1.875 s), falls over 2 bars, and rests for 3 bars. Holding at peak and trough
 * keeps brightness reversals well outside any 1 s flash window.
 */
const barChaseSteps = [0.35, 0.68, 1, 1, 0.68, 0.35, 0.35, 0.35] as const;

/** 7 beams per fan (left bank then right bank), crossing in a V. */
const beamsPerSide = 7;
const radToDeg = 180 / Math.PI;
const fanBasePanDeg = 0.5 * radToDeg;
const fanSpreadDeg = 0.13 * radToDeg;
// Sweep between 13.6° and 28.6° across 8 bars (15° travel, max speed ~1.6°/s,
// cap 12°/s) so the fans cross inward without grazing narrow phone gutters.
const beamPanCenterOffsetDeg = -7.5;
const beamPanSwingDeg = 7.5;
const beamTiltSwingDeg = 12; // 0°..12° across 8 bars (max speed ~1.3°/s, cap 12°/s)

const cosineEase = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t);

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

/**
 * `?rig-at=<seconds>` pins program time for screenshots. Production builds
 * ignore it.
 */
export function pinnedEpochMs(
  search: string,
  nodeEnv: string | undefined,
): number | null {
  if (nodeEnv === "production") return null;
  const raw = new URLSearchParams(search).get("rig-at");
  if (!raw) return null;
  const seconds = Number(raw);
  if (!Number.isFinite(seconds) || seconds < 0) return null;
  return seconds * 1000;
}

/** `show` is the moving broadcast program; `still` is a lit resting room; `house` is parked. */
export type RigMode = "show" | "still" | "house";

export type BeamState = {
  /** Horizontal sweep angle in degrees (positive points right from vertical). */
  pan: number;
  /** Vertical tilt in degrees. */
  tilt: number;
  /** Beam intensity, 0..1. */
  intensity: number;
};

export type RigRowState = {
  colors: FixtureColors;
  level: number;
  lenses: readonly number[];
  batten: number;
};

export type RigState = {
  /** `change` runs 0 to 1, linearly, across the last 8 bars of a look's window. */
  look: { current: LookId; next: LookId; change: number };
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
  /** 8 intensities: 4 left (outer to inner), then 4 right (outer to inner). */
  bars: readonly number[];
  /** 14 beams: 7 left fan, then 7 right fan. */
  beams: readonly BeamState[];
  haze: { density: number; drift: number };
};

function makeRows(colors: FixtureColors, level: number): RigRowState[] {
  return Array.from({ length: rowCount }, () => ({
    colors,
    level,
    lenses: zeroLenses,
    batten: 0,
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

function makeRollingRows(current: Look, next: Look, sinceWindowMs: number): RigRowState[] {
  return Array.from({ length: rowCount }, (_, row) => {
    const { level, isNew } = rollOf(row, sinceWindowMs);
    return {
      colors: (isNew ? next : current).fixtures,
      level,
      lenses: zeroLenses,
      batten: 0,
    };
  });
}

function makeBeams(panDeltaDeg: number, tiltDeg: number, intensity: number): BeamState[] {
  const beams: BeamState[] = [];
  for (let side = 0; side < 2; side += 1) {
    const sign = side === 0 ? 1 : -1;
    const basePan = sign * fanBasePanDeg + sign * panDeltaDeg;
    for (let i = 0; i < beamsPerSide; i += 1) {
      beams.push({
        pan: basePan + (i - 3) * fanSpreadDeg,
        tilt: tiltDeg,
        intensity,
      });
    }
  }
  return beams;
}

function showBarsAt(programMs: number): number[] {
  const barIndex = Math.floor(programMs / barMs);
  const barFrac = (programMs % barMs) / barMs;
  const ease = cosineEase(barFrac);
  const stepCount = barChaseSteps.length;
  const side: number[] = [];
  for (let i = 0; i < barsPerSide; i += 1) {
    // Space adjacent bars by 2 steps in the 8-bar table so one peak always walks
    // cleanly across the wall and total gutter light stays steady.
    const step = (((barIndex - 2 * i) % stepCount) + stepCount) % stepCount;
    const nextStep = (step + 1) % stepCount;
    const from = barChaseSteps[step]!;
    const to = barChaseSteps[nextStep]!;
    side.push(from + (to - from) * ease);
  }
  return [...side, ...side];
}

const fullBars: readonly number[] = [1, 1, 1, 1, 1, 1, 1, 1];
const zeroBars: readonly number[] = [0, 0, 0, 0, 0, 0, 0, 0];
const stillBeams: readonly BeamState[] = makeBeams(0, 0, 1);
const zeroBeams: readonly BeamState[] = makeBeams(0, 0, 0);

/**
 * What the rig shows at a wall-clock time. Pure: the same time and mode give
 * the same state, and `t` matches `t + 1080 s`.
 */
export function rigStateAt(epochMs: number, mode: RigMode): RigState {
  const programMs = wrapProgramMs(epochMs);
  const lookIndex = Math.floor(programMs / lookWindowMs);
  const current = looks[lookIndex]!;
  const next = looks[(lookIndex + 1) % looks.length]!;

  if (mode === "still") {
    return {
      look: { current: current.id, next: next.id, change: 0 },
      room: { ...current.room, backWallLevel: 1 },
      rows: makeRows(current.fixtures, 1),
      structure: { level: 0, color: workLightColor },
      strips: { level: 1 },
      bars: fullBars,
      beams: stillBeams,
      haze: { density: 1, drift: 0 },
    };
  }

  if (mode === "house") {
    return {
      look: { current: current.id, next: next.id, change: 0 },
      room: { ...current.room, backWallLevel: 0 },
      rows: makeRows(current.fixtures, 0),
      structure: { level: houseStructureLevel, color: workLightColor },
      strips: { level: 0 },
      bars: zeroBars,
      beams: zeroBeams,
      haze: { density: 0, drift: 0 },
    };
  }

  const windowMs = programMs % lookWindowMs;
  const change = windowMs < changeStartMs ? 0 : (windowMs - changeStartMs) / changeMs;
  const roomMix = cosineEase(change);
  const rows = makeRollingRows(current, next, windowMs);
  const frontLevel = rows[0]!.level;
  const room = {
    haze: interpolateViaNeutral(current.room.haze, next.room.haze, roomMix),
    backWall: interpolateViaNeutral(current.room.backWall, next.room.backWall, roomMix),
  };

  const phase16 = (programMs % phrase16Ms) / phrase16Ms;
  const breath16 = 0.5 - 0.5 * Math.cos(2 * Math.PI * phase16);
  const panWave = Math.cos((Math.PI * programMs) / phrase8Ms);

  return {
    look: { current: current.id, next: next.id, change },
    room: { ...room, backWallLevel: 0.86 + 0.14 * breath16 },
    rows,
    structure: { level: 0, color: workLightColor },
    strips: { level: 0.65 + 0.35 * breath16 },
    // Round one's bars and beams stand in for the front row's fixtures until the
    // battens and heads replace them, so they go dark with it.
    bars: showBarsAt(programMs).map((level) => level * frontLevel),
    beams: makeBeams(
      beamPanCenterOffsetDeg + beamPanSwingDeg * panWave,
      beamTiltSwingDeg * breath16,
      (0.84 + 0.16 * (1 - breath16)) * frontLevel,
    ),
    haze: {
      density: 0.86 + 0.14 * breath16,
      drift: (programMs % hazeDriftPeriodMs) / hazeDriftPeriodMs,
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
    bars: show.bars.map((level) => level * sw),
    beams: show.beams.map((beam) => ({ ...beam, intensity: beam.intensity * sw })),
    haze: { density: show.haze.density * sw, drift: show.haze.drift },
  };
}
