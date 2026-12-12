/**
 * The pure half of the rig's pixel ceiling check (`rig-ceilings.ts`): which
 * regions of a screenshot belong to which zone, and the brightest pixel in one.
 */
import { inflateSync } from "node:zlib";

import { zoneCeilings } from "../../src/components/dashboard/rig/ceilings";
import { relativeLuminance } from "../../src/components/dashboard/rig/color";
import type { Rect } from "../../src/components/dashboard/rig/zones";

export type { Rect };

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

/** The brightest pixel whose centre falls in the region, as WCAG relative luminance. */
export function brightest(image: Image, region: Region) {
  let peak = { luminance: 0, x: -1, y: -1 };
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
      const i = (y * image.width + x) * 4;
      const luminance = relativeLuminance({
        r: linear[image.pixels[i]],
        g: linear[image.pixels[i + 1]],
        b: linear[image.pixels[i + 2]],
      });
      if (luminance > peak.luminance) peak = { luminance, x, y };
    }
  }
  return peak;
}
