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
};

export type Spine = {
  start: Point;
  end: Point;
};

export type Slab = {
  center: Point;
  halfWidth: number;
  halfHeight: number;
  /** Tilt angle in radians (alternating signs for crossing angles). */
  angle: number;
  /** Normalized depth 0..1 between the front two rows. */
  depth: number;
};

export type RoomGeometry = {
  vanish: Point;
  rows: readonly TrussRow[];
  spines: readonly Spine[];
  slabs: readonly Slab[];
  isDesktop: boolean;
};

export const maxRoomRows = 6;
export const maxRoomSpines = 7;
export const maxRoomSlabs = 6;

const desktopRowCount = maxRoomRows;
const phoneRowCount = 4;
const desktopSpineCount = maxRoomSpines;
const phoneSpineCount = 5;
const desktopZStep = 0.45;
const phoneZStep = 0.55;
const degToRad = Math.PI / 180;

type SlabSpec = {
  /** Normalized horizontal anchor across the viewport width, 0..1. */
  u: number;
  /** Position between row 0 (0) and row 1 (1). */
  bayT: number;
  /** Tilt angle in degrees. */
  angleDeg: number;
  /** Half-width as a fraction of viewport width (before perspective scaling). */
  widthFrac: number;
  /** Half-height as a fraction of the front bay height (before perspective scaling). */
  heightFrac: number;
};

const desktopSlabSpecs: readonly SlabSpec[] = [
  { u: 0.16, bayT: 0.36, angleDeg: 15, widthFrac: 0.088, heightFrac: 0.14 },
  { u: 0.34, bayT: 0.62, angleDeg: -13, widthFrac: 0.084, heightFrac: 0.13 },
  { u: 0.51, bayT: 0.34, angleDeg: 10, widthFrac: 0.095, heightFrac: 0.14 },
  { u: 0.68, bayT: 0.60, angleDeg: -14, widthFrac: 0.084, heightFrac: 0.13 },
  { u: 0.85, bayT: 0.40, angleDeg: 16, widthFrac: 0.088, heightFrac: 0.14 },
];

const phoneSlabSpecs: readonly SlabSpec[] = [
  { u: 0.18, bayT: 0.38, angleDeg: 15, widthFrac: 0.11, heightFrac: 0.13 },
  { u: 0.40, bayT: 0.62, angleDeg: -13, widthFrac: 0.105, heightFrac: 0.12 },
  { u: 0.62, bayT: 0.36, angleDeg: 12, widthFrac: 0.105, heightFrac: 0.13 },
  { u: 0.82, bayT: 0.60, angleDeg: -15, widthFrac: 0.11, heightFrac: 0.12 },
];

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

  const row0 = rows[0]!;
  const row1 = rows[1]!;
  const bayHeight = Math.max(row1.y - row0.y, 24);
  const slabSpecs = isDesktop ? desktopSlabSpecs : phoneSlabSpecs;
  const slabs: Slab[] = slabSpecs.map((spec) => {
    const scale = 1 / (1 + zStep * spec.bayT);
    const center = project({ x: viewport.width * spec.u, y: frontY }, vanish, scale);
    const halfWidth = Math.max(viewport.width * spec.widthFrac * scale, 18);
    const halfHeight = Math.max(Math.min(bayHeight * spec.heightFrac * scale, halfWidth * 0.45), 6);
    return {
      center,
      halfWidth,
      halfHeight,
      angle: spec.angleDeg * degToRad,
      depth: row0.depth + (row1.depth - row0.depth) * spec.bayT,
    };
  });

  return { vanish, rows, spines, slabs, isDesktop };
}
