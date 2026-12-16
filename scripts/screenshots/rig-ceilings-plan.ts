/**
 * The pure half of the rig's pixel ceiling check (`rig-ceilings.ts`): which
 * program times to pin, which regions of a screenshot belong to which zone, and
 * the brightest pixel in one.
 */
import { inflateSync } from "node:zlib";

import { themeTokens, zoneCeilings } from "../../src/components/dashboard/rig/ceilings";
import {
  clipToSrgb,
  oklchToLinearSrgb,
  relativeLuminance,
  type LinearRgb,
} from "../../src/components/dashboard/rig/color";
import { looks, type LookId } from "../../src/components/dashboard/rig/looks";
import type { Rect } from "../../src/components/dashboard/rig/zones";

export type { Rect };

/**
 * The show program's timing (`program.ts` keeps these private; the pin tests
 * check them against `rigStateAt`, so drift fails there).
 */
export const lookWindowSeconds = 180;
const changeSeconds = 15;
/** One bar at 128 BPM. */
export const barSeconds = 1.875;

/** Bar 72 of a look's 96, the converge peak, in seconds into its window. */
const convergePeakSeconds = 72 * barSeconds;

/** A program time to pin: the middle of one look's hold, its converge peak, or the middle of the rolling dark change between two. */
export type RigPin = { label: string; seconds: number } & (
  | { kind: "hold"; look: LookId }
  | { kind: "converge"; look: LookId }
  | { kind: "change"; from: LookId; to: LookId }
);

/**
 * Program times the ceiling check pins, in program order: the middle of each
 * look's hold, its converge peak, then the middle of its rolling dark change
 * into the next look.
 * The change is the last `changeSeconds` (8 bars) of a look's window, and the
 * last look changes into the first.
 */
export const rigPins: readonly RigPin[] = looks.flatMap((look, n): RigPin[] => {
  const next = looks[(n + 1) % looks.length]!;
  return [
    {
      kind: "hold",
      look: look.id,
      label: look.name,
      seconds: n * lookWindowSeconds + lookWindowSeconds / 2,
    },
    {
      kind: "converge",
      look: look.id,
      label: `${look.name} converge`,
      seconds: n * lookWindowSeconds + convergePeakSeconds,
    },
    {
      kind: "change",
      from: look.id,
      to: next.id,
      label: `${look.name} → ${next.name}`,
      seconds: (n + 1) * lookWindowSeconds - changeSeconds / 2,
    },
  ];
});

/** The zone rects measured in the page, in CSS px of the viewport. */
export type ZoneRects = {
  viewport: { width: number; height: number };
  /** The content column's content box. */
  column: Rect;
  /** Bottom of the fly space: the column is floor from here down. */
  flyBottom: number;
  wordmark: Rect | null;
  stripe: Rect | null;
};

export type Region = { include: Rect; exclude: readonly Rect[] };

export type CheckRegion = Region & {
  zone: keyof typeof zoneCeilings;
  ceiling: number;
};

function clip(rect: Rect, viewport: ZoneRects["viewport"]): Rect | null {
  const clipped = {
    left: Math.max(0, rect.left),
    top: Math.max(0, rect.top),
    right: Math.min(viewport.width, rect.right),
    bottom: Math.min(viewport.height, rect.bottom),
  };
  return clipped.right > clipped.left && clipped.bottom > clipped.top ? clipped : null;
}

/** Every zone with a ceiling that is on screen. Open zones have none, so they are not checked. */
export function checkRegions(zones: ZoneRects): CheckRegion[] {
  const regions: CheckRegion[] = [];
  const marked = [zones.wordmark, zones.stripe].filter((rect) => rect !== null);
  const floor = clip(
    { ...zones.column, top: Math.max(zones.column.top, zones.flyBottom) },
    zones.viewport,
  );
  if (floor) {
    regions.push({ zone: "floor", ceiling: zoneCeilings.floor, include: floor, exclude: marked });
  }
  for (const zone of ["wordmark", "stripe"] as const) {
    const rect = zones[zone];
    if (rect && clip(rect, zones.viewport)) {
      regions.push({ zone, ceiling: zoneCeilings[zone], include: rect, exclude: [] });
    }
  }
  return regions;
}

export type Image = { width: number; height: number; pixels: Uint8Array };

function paeth(a: number, b: number, c: number) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/** Decodes the 8-bit, non-interlaced RGB or RGBA PNGs that Chromium screenshots are, to RGBA. */
export function decodePng(file: Buffer): Image {
  let offset = 8;
  let width = 0;
  let height = 0;
  let channels = 0;
  const data: Buffer[] = [];
  while (offset < file.length) {
    const length = file.readUInt32BE(offset);
    const type = file.toString("ascii", offset + 4, offset + 8);
    const body = file.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      const [depth, color, , , interlace] = body.subarray(8);
      channels = { 2: 3, 6: 4 }[color] ?? 0;
      if (depth !== 8 || channels === 0 || interlace !== 0) {
        throw new Error(`Unsupported PNG: depth ${depth}, color type ${color}, interlace ${interlace}.`);
      }
    } else if (type === "IDAT") {
      data.push(body);
    }
    offset += 12 + length;
  }

  const raw = inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const rows = new Uint8Array(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i += 1) {
      const left = i >= channels ? rows[y * stride + i - channels] : 0;
      const up = y > 0 ? rows[(y - 1) * stride + i] : 0;
      const upLeft = y > 0 && i >= channels ? rows[(y - 1) * stride + i - channels] : 0;
      const predictor = [0, left, up, (left + up) >> 1, paeth(left, up, upLeft)][filter];
      if (predictor === undefined) throw new Error(`Unknown PNG filter ${filter}.`);
      rows[y * stride + i] = (line[i] + predictor) & 0xff;
    }
  }

  if (channels === 4) return { width, height, pixels: rows };
  const pixels = new Uint8Array(width * height * 4);
  for (let p = 0; p < width * height; p += 1) {
    pixels.set(rows.subarray(p * 3, p * 3 + 3), p * 4);
    pixels[p * 4 + 3] = 255;
  }
  return { width, height, pixels };
}

const linear = Array.from({ length: 256 }, (_, byte) => {
  const c = byte / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

const inside = (rect: Rect, x: number, y: number) =>
  x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom;

/** One pixel of a screenshot as linear-light sRGB. */
export function linearRgbAt(image: Image, x: number, y: number): LinearRgb {
  const i = (y * image.width + x) * 4;
  return { r: linear[image.pixels[i]], g: linear[image.pixels[i + 1]], b: linear[image.pixels[i + 2]] };
}

function pixelLuminance(image: Image, x: number, y: number) {
  return relativeLuminance(linearRgbAt(image, x, y));
}

function forEachPixel(
  image: Image,
  region: Region,
  visit: (luminance: number, x: number, y: number) => void,
) {
  const top = Math.max(0, Math.floor(region.include.top));
  const bottom = Math.min(image.height, Math.ceil(region.include.bottom));
  const left = Math.max(0, Math.floor(region.include.left));
  const right = Math.min(image.width, Math.ceil(region.include.right));
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const cx = x + 0.5;
      const cy = y + 0.5;
      if (!inside(region.include, cx, cy)) continue;
      if (region.exclude.some((rect) => inside(rect, cx, cy))) continue;
      visit(pixelLuminance(image, x, y), x, y);
    }
  }
}

/** The brightest pixel whose centre falls in the region, as WCAG relative luminance. */
export function brightest(image: Image, region: Region) {
  let peak = { luminance: 0, x: -1, y: -1 };
  forEachPixel(image, region, (luminance, x, y) => {
    if (luminance > peak.luminance) peak = { luminance, x, y };
  });
  return peak;
}

const bgLuminance = relativeLuminance(clipToSrgb(oklchToLinearSrgb(themeTokens.bg)));

/** Minimum median luminance in the 32px floor band next to the fly space: halfway from `--color-bg` to the floor ceiling. */
export const floorMinLuminance = bgLuminance + 0.5 * (zoneCeilings.floor - bgLuminance);

/** The 32px band of floor right below the fly space, when the fly space is on screen. */
export function floorTopBand(zones: ZoneRects): Region | null {
  if (zones.flyBottom < 0 || zones.flyBottom >= zones.viewport.height) return null;
  const top = Math.max(zones.column.top, zones.flyBottom);
  const band = clip(
    { ...zones.column, top, bottom: Math.min(zones.column.bottom, top + 32) },
    zones.viewport,
  );
  if (!band) return null;
  const exclude = [zones.wordmark, zones.stripe].filter((rect) => rect !== null);
  return { include: band, exclude };
}

/** Median WCAG relative luminance of all pixels whose centre falls in the region. */
export function medianLuminance(image: Image, region: Region) {
  const values: number[] = [];
  forEachPixel(image, region, (luminance) => values.push(luminance));
  if (values.length === 0) return 0;
  values.sort((a, b) => a - b);
  const mid = Math.floor(values.length / 2);
  return values.length % 2 === 1 ? values[mid]! : (values[mid - 1]! + values[mid]!) / 2;
}

export const edgeStepPx = 4;
export const maxEdgeLuminanceStep = 0.004;

export type EdgeKind = "fly-floor" | "gutter-floor" | "wordmark-floor";

/** A 1px-wide horizontal (`axis: "x"`) or vertical (`axis: "y"`) line crossing a zone edge. */
export type Scanline = {
  edge: EdgeKind;
  axis: "x" | "y";
  fixed: number;
  start: number;
  end: number;
};

function pushScanline(
  lines: Scanline[],
  scanline: Scanline,
  viewport: ZoneRects["viewport"],
) {
  const fixedMax = (scanline.axis === "x" ? viewport.height : viewport.width) - 1;
  const axisMax = (scanline.axis === "x" ? viewport.width : viewport.height) - 1;
  const fixed = Math.round(scanline.fixed);
  const start = Math.max(0, Math.floor(scanline.start));
  const end = Math.min(axisMax, Math.ceil(scanline.end));
  if (fixed < 0 || fixed > fixedMax || end - start < edgeStepPx) return;
  lines.push({ ...scanline, fixed, start, end });
}

/** Scanlines crossing each zone boundary on screen: fly space, gutters, and wordmark into the floor. */
export function edgeScanlines(zones: ZoneRects): Scanline[] {
  const lines: Scanline[] = [];
  const { viewport, column, flyBottom, wordmark, stripe } = zones;
  const colWidth = column.right - column.left;
  const add = (scanline: Scanline) => pushScanline(lines, scanline, viewport);

  if (flyBottom > 0 && flyBottom < viewport.height && colWidth > 0) {
    const belowLimit =
      wordmark && wordmark.top > flyBottom ? wordmark.top - 1 : viewport.height - 1;
    for (const frac of [0.2, 0.35, 0.5, 0.65, 0.8]) {
      add({
        edge: "fly-floor",
        axis: "y",
        fixed: column.left + colWidth * frac,
        start: flyBottom - 32,
        end: Math.min(flyBottom + 24, belowLimit),
      });
    }
  }

  const floorTop = Math.max(0, column.top, flyBottom);
  const floorBottom = Math.min(viewport.height, column.bottom);
  if (floorBottom > floorTop) {
    const floorHeight = floorBottom - floorTop;
    const rows = [
      ...(flyBottom >= 0 && flyBottom + 14 < floorBottom ? [flyBottom + 14] : []),
      floorTop + floorHeight * 0.2,
      floorTop + floorHeight * 0.5,
      floorTop + floorHeight * 0.8,
    ];
    const inMarked = (x: number, y: number) =>
      [wordmark, stripe].some((rect) => rect !== null && inside(rect, x, y));

    for (const y of rows) {
      if (column.left > 2 && !inMarked(column.left + 4, y)) {
        add({ edge: "gutter-floor", axis: "x", fixed: y, start: column.left - 24, end: column.left + 24 });
      }
      if (column.right < viewport.width - 2 && !inMarked(column.right - 4, y)) {
        add({ edge: "gutter-floor", axis: "x", fixed: y, start: column.right - 24, end: column.right + 24 });
      }
    }
  }

  if (wordmark && clip(wordmark, viewport)) {
    const wWidth = wordmark.right - wordmark.left;
    const wHeight = wordmark.bottom - wordmark.top;
    const addWordmarkEdge = (
      axis: "x" | "y",
      origin: number,
      span: number,
      start: number,
      end: number,
    ) => {
      for (const frac of [0.25, 0.5, 0.75]) {
        add({ edge: "wordmark-floor", axis, fixed: origin + span * frac, start, end });
      }
    };

    if (wordmark.top > flyBottom + 4 && wordmark.top < viewport.height) {
      addWordmarkEdge(
        "y",
        wordmark.left,
        wWidth,
        Math.max(flyBottom, wordmark.top - 24),
        Math.min(wordmark.bottom, wordmark.top + 48),
      );
    }
    if (wordmark.bottom > 0 && wordmark.bottom < viewport.height - 4) {
      const belowLimit =
        stripe && stripe.top > wordmark.bottom ? stripe.top - 1 : viewport.height - 1;
      addWordmarkEdge(
        "y",
        wordmark.left,
        wWidth,
        Math.max(wordmark.top, wordmark.bottom - 48),
        Math.min(belowLimit, wordmark.bottom + 24),
      );
    }
    if (wordmark.right < column.right - 4) {
      addWordmarkEdge(
        "x",
        wordmark.top,
        wHeight,
        Math.max(wordmark.left, wordmark.right - 48),
        Math.min(column.right - 1, wordmark.right + 24),
      );
    }
    if (wordmark.left > column.left + 4) {
      addWordmarkEdge(
        "x",
        wordmark.top,
        wHeight,
        Math.max(column.left, wordmark.left - 24),
        Math.min(wordmark.right, wordmark.left + 48),
      );
    }
  }

  return lines;
}

/** Largest luminance change between two pixels `step` px apart along a scanline. */
export function maxLuminanceStep(image: Image, scanline: Scanline, step = edgeStepPx) {
  let worst = { diff: 0, x: -1, y: -1 };
  const sample = (pos: number) =>
    scanline.axis === "x"
      ? pixelLuminance(image, pos, scanline.fixed)
      : pixelLuminance(image, scanline.fixed, pos);

  for (let pos = scanline.start; pos + step <= scanline.end; pos += 1) {
    const diff = Math.abs(sample(pos + step) - sample(pos));
    if (diff > worst.diff) {
      const mid = pos + Math.floor(step / 2);
      worst =
        scanline.axis === "x"
          ? { diff, x: mid, y: scanline.fixed }
          : { diff, x: scanline.fixed, y: mid };
    }
  }
  return worst;
}
