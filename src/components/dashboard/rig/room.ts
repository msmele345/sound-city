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

export type RoomGeometry = {
  vanish: Point;
  rows: readonly TrussRow[];
  spines: readonly Spine[];
  strips: readonly Strip[];
  /** Hero heads: 16 at `lg` and up (row 0 then row 1), 8 below (row 0). */
  heads: readonly Head[];
  /** Lenses on every other row: 8 per row, front to back. */
  lenses: readonly Lens[];
  isDesktop: boolean;
};

export const maxRoomRows = 6;
export const maxRoomSpines = 7;
export const headsPerRow = 8;
export const lensesPerRow = 8;
export const maxRoomHeads = 2 * headsPerRow;
export const maxRoomLenses = 4 * lensesPerRow;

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
const desktopZStep = 0.45;
const phoneZStep = 0.55;

/** Project a point on the front plane (z = 1) toward the vanishing point by `scale = 1 / z`. */
function project(front: Point, vanish: Point, scale: number): Point {
  return {
    x: vanish.x + (front.x - vanish.x) * scale,
    y: vanish.y + (front.y - vanish.y) * scale,
  };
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

  return { vanish, rows, spines, strips, heads, lenses, isDesktop };
}
