import { lgMinWidthPx, type RigZones } from "./zones";

export type Point = { x: number; y: number };

export type TrussRow = {
  /** Front to back, 0 is closest to the listener. */
  index: number;
  left: number;
  right: number;
  y: number;
  /** Perspective scale: 1 at the front row, shrinking toward 0 with depth. */
  scale: number;
  /** Normalized depth from 0 (front row) to 1 (back row), for aerial perspective. */
  depth: number;
  /** Half the gap between the row's two chords. The strip lies on the lower one. */
  halfChord: number;
};

export type Spine = {
  start: Point;
  end: Point;
};

/** The LED line along a truss row's lower chord. */
export type Strip = {
  left: number;
  right: number;
  y: number;
  /** The row's perspective scale, for the strip's width and glow. */
  scale: number;
  /** The row's normalized depth, for aerial perspective. */
  depth: number;
};

/** A moving head on a hero row (a front truss row). `index` runs 0..7, left to right. */
export type Head = {
  row: number;
  index: number;
  x: number;
  y: number;
  /** The row's perspective scale. */
  scale: number;
};

/** A head on a row without hero heads: a glowing point, front to back by row. */
export type Lens = {
  row: number;
  index: number;
  x: number;
  y: number;
  scale: number;
  /** The row's normalized depth, for aerial perspective. */
  depth: number;
};

/** An LED batten hung from one end of a truss row, running down toward the floor. */
export type Batten = {
  /** Truss row, 0 is closest to the listener. */
  row: number;
  side: "left" | "right";
  /** Centre, in CSS px. */
  x: number;
  /** Hangs from its row's lower chord: `row.y + row.halfChord`. */
  top: number;
  bottom: number;
  /** The row's perspective scale. */
  scale: number;
  /** The row's normalized depth, for aerial perspective. */
  depth: number;
  /** A front batten that runs down the open gutter below the fly space. */
  inGutter: boolean;
};

/** One of the LED wall's four sections: an axis-aligned rectangle at truss row 1's depth, in CSS px. */
export type LedSection = {
  /** 0..3, left to right. */
  index: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
  /** Row 1's perspective scale, for the edge's width. */
  scale: number;
  /** Row 1's normalized depth, for aerial perspective. */
  depth: number;
};

export type RoomGeometry = {
  vanish: Point;
  /** Where converged beams cross: the wordmark's horizontal center, up in the open fly space. Anchored at scroll 0. */
  convergePoint: Point;
  rows: readonly TrussRow[];
  spines: readonly Spine[];
  strips: readonly Strip[];
  /** Hero heads: 16 at `lg` and up (row 0 then row 1), 8 below (row 0). */
  heads: readonly Head[];
  /** Lenses on every other row: 8 per row, front to back. */
  lenses: readonly Lens[];
  /** Battens hung from both ends of each row at `lg` and up, front to back, left then right per row. None below. */
  battens: readonly Batten[];
  /** The LED wall hung from row 1: four sections left to right at `lg` and up, none below or where the fly space is too short. */
  ledWall: readonly LedSection[];
  isDesktop: boolean;
};

export const maxRoomRows = 6;
export const maxRoomSpines = 7;
export const headsPerRow = 8;
export const lensesPerRow = 8;
export const maxRoomHeads = 2 * headsPerRow;
export const maxRoomLenses = 4 * lensesPerRow;
export const maxRoomBattens = 2 * maxRoomRows;
export const ledWallSections = 4;

/** Light never starts closer than this to a dimmer zone (half-res texel bleed). Interpolated into the shaders. */
export const zoneInsetPx = 4;

/** The fly space's ceiling feather: a share of the stage, clamped. Interpolated into the shaders. */
export const flyFeather = { share: 0.48, minPx: 106, maxPx: 124 } as const;

/** The fly feather's width at a stage height, in CSS px. */
export function flyFeatherPx(stage: number): number {
  return Math.min(Math.max(flyFeather.share * stage, flyFeather.minPx), flyFeather.maxPx);
}

/** How far below the converge point the crossed cores still show. */
export const convergeReachPx = 32;

/** The converge point keeps this far below the lowest hero head, so every aim points down. */
const convergeClearancePx = 24;

/** The LED wall hangs this far below row 1's lowest hero head, and ends this far above the fly feather. */
const ledWallDropPx = 6;
const ledWallFeatherClearancePx = 2;
/** The band keeps this far inside row 1's span, clipped to the viewport. */
const ledWallEdgeMarginPx = 8;
/** Sections are 2:1 landscape, with gaps of a third of a section's width. */
const ledWallAspect = 2;
const ledWallGapShare = 1 / 3;
/** Under this height a section can't read, so the wall isn't hung (short viewports). */
const ledWallMinHeightPx = 24;

/** How many front truss rows carry hero heads. */
export function heroRowCount(isDesktop: boolean) {
  return isDesktop ? 2 : 1;
}

const desktopRowCount = maxRoomRows;
const phoneRowCount = 4;
const desktopSpineCount = maxRoomSpines;
const phoneSpineCount = 5;
/** A truss row's half-height at the front plane, and the least it thins to in the distance. */
const chordHalfHeightPx = 5.2;
const chordHalfHeightMinPx = 1.4;
/** Heads keep this far from the viewport edges, since the front rows overhang them. */
const headEdgeMarginPx = 24;
/** How far a head or lens hangs below its row's lower chord, at the front plane. */
const headHangPx = 4;
const lensHangPx = 3;
/** A batten's centre keeps this far from its viewport edge, and rear battens at least this far apart. */
const battenEdgeInsetPx = 12;
/** Gutter battens stand one per 48px. The innermost core stays 36px clear of the column so its halo feathers into the floor. */
const battenGutterPitchPx = 48;
const battenColumnClearancePx = 36;
/** A rear batten stands at least this far (at the front plane, scaled by depth) inside the one in front. */
const battenRearGapPx = 24;
const desktopZStep = 0.45;
const phoneZStep = 0.55;

/**
 * A head's pan once it has gathered toward `target` by `converge` (0 to 1): the
 * program's pan at 0, the angle that points exactly at the target at 1. Pan is
 * degrees from straight down, positive right, as the renderer reads it.
 */
export function convergedPan(pan: number, converge: number, head: Point, target: Point): number {
  const aimPan = (Math.atan2(target.x - head.x, target.y - head.y) * 180) / Math.PI;
  return pan + converge * (aimPan - pan);
}

/** A hero row's tilt at rest, in degrees, front row then second: tilt above it swings the beam upstage. */
export const restingTiltDeg: readonly number[] = [8, 16];

/** How far toward the vanishing point a beam swings at the tilt wave's peak tilt. */
const tiltUpstagePeakWeight = 0.6;
/** The tilt wave's peak tilt, in degrees: keep in step with the `tilt-wave` move in cues.ts, which rolls 0 to 30. */
const tiltWavePeakDeg = 30;
const degToRad = Math.PI / 180;

/**
 * How far a head at `tilt` degrees on hero row `row` leans its beam toward the
 * vanishing point, 0 to 1: 0 at or below the row's resting tilt, about 0.6 at
 * the tilt wave's 30° peak. A `1 - cos` curve keeps the ±3° wobble of the fan
 * and cross around rest down to a 1 to 3% swing.
 */
export function tiltUpstageWeight(tilt: number, row: number): number {
  const rest = restingTiltDeg[Math.min(row, restingTiltDeg.length - 1)]!;
  if (!(tilt > rest)) return 0;
  const lean = (1 - Math.cos((tilt - rest) * degToRad)) / (1 - Math.cos((tiltWavePeakDeg - rest) * degToRad));
  return Math.min(Math.max(tiltUpstagePeakWeight * lean, 0), 1);
}

/**
 * The pan a hero head's beam is aimed at on screen: the program's pan, swung
 * toward the vanishing point by how far the head has tilted upstage, then
 * gathered toward the converge point by `converge`. The renderer and the speed
 * guard both aim through this.
 */
export function aimedPan(
  head: { pan: number; tilt: number; converge: number },
  placed: Point & { row: number },
  room: { vanish: Point; convergePoint: Point },
): number {
  const leaned = convergedPan(head.pan, tiltUpstageWeight(head.tilt, placed.row), placed, room.vanish);
  return convergedPan(leaned, head.converge, placed, room.convergePoint);
}

/** Project a point on the front plane (z = 1) toward the vanishing point by `scale = 1 / z`. */
function project(front: Point, vanish: Point, scale: number): Point {
  return {
    x: vanish.x + (front.x - vanish.x) * scale,
    y: vanish.y + (front.y - vanish.y) * scale,
  };
}

/**
 * Hang a batten from each end of each row. Per side, front to back: while a
 * row's own end is at or outside the next gutter slot and that slot clears the
 * content column, the batten stands in the gutter at that slot. The first row
 * that misses ends the gutter run for good. Every later batten hangs in the
 * fly space, inside the one in front and no lower than the fly space.
 */
function placeBattens(
  rows: readonly TrussRow[],
  vanish: Point,
  viewport: { width: number; height: number },
  zones: RigZones,
  stageBottom: number,
): Batten[] {
  // An unmeasured column has no gutter to stand in.
  const measured = zones.column.right > zones.column.left;
  const gutterWidth = {
    left: measured ? Math.max(zones.column.left, 0) : 0,
    right: measured ? Math.max(viewport.width - zones.column.right, 0) : 0,
  };
  const bySide = (["left", "right"] as const).map((side) => {
    const out: Batten[] = [];
    let gutterOpen = true;
    let gutterCount = 0;
    let previousInset = 0;
    for (const row of rows) {
      const naturalInset = side === "left" ? row.left : viewport.width - row.right;
      const slot = battenEdgeInsetPx + battenGutterPitchPx * gutterCount;
      const floor = vanish.y + (viewport.height - vanish.y) * row.scale;
      let inset: number;
      let inGutter = false;
      if (
        gutterOpen &&
        naturalInset <= slot &&
        slot <= gutterWidth[side] - battenColumnClearancePx
      ) {
        inset = slot;
        inGutter = true;
        gutterCount += 1;
      } else {
        gutterOpen = false;
        inset = Math.max(
          naturalInset,
          previousInset + battenRearGapPx * row.scale,
          battenEdgeInsetPx,
        );
      }
      previousInset = inset;
      out.push({
        row: row.index,
        side,
        x: side === "left" ? inset : viewport.width - inset,
        top: row.y + row.halfChord,
        bottom: inGutter ? floor : Math.min(floor, stageBottom),
        scale: row.scale,
        depth: row.depth,
        inGutter,
      });
    }
    return out;
  });
  // Left then right within each row.
  return rows.flatMap((row) => bySide.map((side) => side[row.index]!));
}

/**
 * Hang the LED wall from row 1: the tallest 2:1 sections that fit between row
 * 1's hero heads and the fly feather, with the band (4 sections and 3 gaps of a
 * third of a width) centered on row 1 and inside its span clipped to the viewport.
 */
function placeLedWall(
  viewport: { width: number; height: number },
  row: TrussRow,
  heads: readonly Head[],
  stage: number,
): LedSection[] {
  const rowHeads = heads.filter((head) => head.row === row.index);
  if (rowHeads.length === 0) return [];
  const top = Math.max(...rowHeads.map((head) => head.y)) + ledWallDropPx;
  const lowestBottom = stage - zoneInsetPx - flyFeatherPx(stage) - ledWallFeatherClearancePx;
  const bandShare = ledWallSections + (ledWallSections - 1) * ledWallGapShare;
  const span = Math.min(row.right, viewport.width) - Math.max(row.left, 0) - 2 * ledWallEdgeMarginPx;
  const width = Math.min(ledWallAspect * (lowestBottom - top), span / bandShare);
  const height = width / ledWallAspect;
  if (!(height >= ledWallMinHeightPx)) return [];
  const gap = width * ledWallGapShare;
  const left = (row.left + row.right) / 2 - (bandShare * width) / 2;
  return Array.from({ length: ledWallSections }, (_, index) => ({
    index,
    left: left + index * (width + gap),
    top,
    right: left + index * (width + gap) + width,
    bottom: top + height,
    scale: row.scale,
    depth: row.depth,
  }));
}

/**
 * Compute the room's one-point perspective geometry from the viewport and
 * measured zones. Anchored to scroll 0 so the room never drags on scroll.
 */
export function computeRoom(
  viewport: { width: number; height: number },
  zones: RigZones,
): RoomGeometry {
  const isDesktop = viewport.width >= lgMinWidthPx;
  const stage = Math.max(zones.stageBottom, 120);
  const scrollY = zones.stageBottom - zones.flyBottom;
  const { wordmark } = zones;
  const hasWordmark = wordmark.right > wordmark.left && wordmark.bottom > wordmark.top;
  const vanish: Point = hasWordmark
    ? {
        x: 0.5 * (wordmark.left + wordmark.right),
        y: 0.5 * (wordmark.top + wordmark.bottom) + scrollY,
      }
    : {
        x: viewport.width * 0.5,
        y: stage + 60,
      };

  const rowCount = isDesktop ? desktopRowCount : phoneRowCount;
  const zStep = isDesktop ? desktopZStep : phoneZStep;
  const frontY = Math.min(Math.max(12, stage * 0.055), vanish.y - 40);
  const overhang = Math.max(viewport.width * 0.14, 48);
  const frontLeft = -overhang;
  const frontRight = viewport.width + overhang;

  const rows: TrussRow[] = [];
  for (let i = 0; i < rowCount; i += 1) {
    const scale = 1 / (1 + zStep * i);
    const depth = rowCount > 1 ? i / (rowCount - 1) : 0;
    const leftPt = project({ x: frontLeft, y: frontY }, vanish, scale);
    const rightPt = project({ x: frontRight, y: frontY }, vanish, scale);
    rows.push({
      index: i,
      left: leftPt.x,
      right: rightPt.x,
      y: leftPt.y,
      scale,
      depth,
      halfChord: Math.max(chordHalfHeightPx * scale, chordHalfHeightMinPx),
    });
  }

  const backScale = rows.at(-1)!.scale;
  const spineCount = isDesktop ? desktopSpineCount : phoneSpineCount;
  const spines: Spine[] = [];
  for (let i = 0; i < spineCount; i += 1) {
    const t = i / (spineCount - 1);
    const start: Point = {
      x: frontLeft + (frontRight - frontLeft) * t,
      y: frontY,
    };
    spines.push({
      start,
      end: project(start, vanish, backScale),
    });
  }

  const strips: Strip[] = rows.map((row) => ({
    left: row.left,
    right: row.right,
    y: row.y + row.halfChord,
    scale: row.scale,
    depth: row.depth,
  }));

  const heroRows = heroRowCount(isDesktop);
  const evenly = (from: number, to: number, index: number) =>
    from + (to - from) * ((index + 0.5) / headsPerRow);

  const heads: Head[] = [];
  const lenses: Lens[] = [];
  for (const row of rows) {
    const hangY = row.y + row.halfChord;
    if (row.index < heroRows) {
      const from = Math.max(row.left, headEdgeMarginPx);
      const to = Math.min(row.right, viewport.width - headEdgeMarginPx);
      for (let index = 0; index < headsPerRow; index += 1) {
        heads.push({
          row: row.index,
          index,
          x: evenly(from, to, index),
          y: hangY + headHangPx * row.scale,
          scale: row.scale,
        });
      }
    } else {
      for (let index = 0; index < lensesPerRow; index += 1) {
        lenses.push({
          row: row.index,
          index,
          x: evenly(row.left, row.right, index),
          y: hangY + lensHangPx * row.scale,
          scale: row.scale,
          depth: row.depth,
        });
      }
    }
  }

  const battens = isDesktop
    ? placeBattens(rows, vanish, viewport, zones, stage)
    : [];

  const lowestHeroHeadY = Math.max(...heads.map((head) => head.y));
  const convergePoint: Point = {
    x: vanish.x,
    y: Math.max(
      stage - zoneInsetPx - flyFeatherPx(stage) - convergeReachPx,
      lowestHeroHeadY + convergeClearancePx,
    ),
  };

  const ledWall = isDesktop ? placeLedWall(viewport, rows[1]!, heads, stage) : [];

  return { vanish, convergePoint, rows, spines, strips, heads, lenses, battens, ledWall, isDesktop };
}
