import { deflateSync } from "node:zlib";

import { looks } from "../../src/components/dashboard/rig/looks";
import { rigStateAt } from "../../src/components/dashboard/rig/program";

import {
  brightest,
  checkRegions,
  decodePng,
  edgeScanlines,
  floorMinLuminance,
  floorTopBand,
  maxEdgeLuminanceStep,
  maxLuminanceStep,
  medianLuminance,
  rigPins,
  type Rect,
} from "./rig-ceilings-plan";

/** A PNG built by hand: 8-bit RGB, each row with the given filter byte. */
function png(width: number, rows: number[][], filter = 0) {
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, "ascii");
    return Buffer.concat([head, data, Buffer.alloc(4)]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(rows.length, 4);
  header[8] = 8;
  header[9] = 2;
  const raw = Buffer.concat(rows.map((row) => Buffer.from([filter, ...row])));
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const rect = (left: number, top: number, right: number, bottom: number): Rect => ({
  left,
  top,
  right,
  bottom,
});

describe("decodePng", () => {
  it("reads unfiltered RGB rows as RGBA pixels", () => {
    const image = decodePng(png(2, [[10, 20, 30, 40, 50, 60]]));

    expect(image.width).toBe(2);
    expect(image.height).toBe(1);
    expect([...image.pixels]).toEqual([10, 20, 30, 255, 40, 50, 60, 255]);
  });

  it("undoes the Sub filter", () => {
    // Sub stores each byte minus the byte one pixel to the left.
    const image = decodePng(png(2, [[10, 20, 30, 30, 30, 30]], 1));

    expect([...image.pixels]).toEqual([10, 20, 30, 255, 40, 50, 60, 255]);
  });
});

describe("checkRegions", () => {
  const zones = {
    viewport: { width: 1000, height: 800 },
    column: rect(100, 20, 900, 2000),
    flyBottom: 200,
    wordmark: rect(100, 240, 600, 340),
    stripe: rect(100, 380, 900, 388),
  };

  it("checks the floor inside the column below the fly space, without the wordmark and stripe", () => {
    const floor = checkRegions(zones).find((region) => region.zone === "floor")!;

    expect(floor.include).toEqual(rect(100, 200, 900, 800));
    expect(floor.exclude).toEqual([zones.wordmark, zones.stripe]);
  });

  it("checks the wordmark and the stripe against their own ceilings", () => {
    const regions = checkRegions(zones);
    const wordmark = regions.find((region) => region.zone === "wordmark")!;
    const stripe = regions.find((region) => region.zone === "stripe")!;

    expect(wordmark.include).toEqual(zones.wordmark);
    expect(stripe.include).toEqual(zones.stripe);
    expect(wordmark.ceiling).toBeGreaterThan(stripe.ceiling);
    expect(stripe.ceiling).toBeGreaterThan(
      regions.find((region) => region.zone === "floor")!.ceiling,
    );
  });

  it("skips zones scrolled out of the viewport", () => {
    const scrolled = {
      ...zones,
      flyBottom: -400,
      wordmark: rect(100, -360, 600, -260),
      stripe: rect(100, -220, 900, -212),
    };

    expect(checkRegions(scrolled).map((region) => region.zone)).toEqual(["floor"]);
  });
});

describe("brightest", () => {
  // A 4×2 image, dark everywhere except one white pixel at (3, 1).
  const pixels = new Uint8Array(4 * 2 * 4).fill(0);
  const white = (1 * 4 + 3) * 4;
  pixels.set([255, 255, 255, 255], white);
  const image = { width: 4, height: 2, pixels };

  it("finds the brightest pixel inside a region, as relative luminance", () => {
    const peak = brightest(image, { include: rect(0, 0, 4, 2), exclude: [] });

    expect(peak).toMatchObject({ x: 3, y: 1 });
    expect(peak.luminance).toBeCloseTo(1, 6);
  });

  it("ignores pixels outside the region and inside its exclusions", () => {
    expect(brightest(image, { include: rect(0, 0, 3, 2), exclude: [] }).luminance).toBe(0);
    expect(
      brightest(image, { include: rect(0, 0, 4, 2), exclude: [rect(3, 1, 4, 2)] })
        .luminance,
    ).toBe(0);
  });
});

describe("floorTopBand and medianLuminance", () => {
  const zones = {
    viewport: { width: 1000, height: 800 },
    column: rect(100, 20, 900, 2000),
    flyBottom: 200,
    wordmark: rect(100, 224, 600, 340),
    stripe: rect(100, 380, 900, 388),
  };

  it("picks the 32px floor band below the fly space, excluding wordmark and stripe", () => {
    const band = floorTopBand(zones)!;

    expect(band.include).toEqual(rect(100, 200, 900, 232));
    expect(band.exclude).toEqual([zones.wordmark, zones.stripe]);
  });

  it("skips the top band once the fly space has scrolled off screen", () => {
    expect(floorTopBand({ ...zones, flyBottom: -10 })).toBeNull();
  });

  it("places the floor minimum halfway from --color-bg to the floor ceiling", () => {
    expect(floorMinLuminance).toBeGreaterThan(0.005);
    expect(floorMinLuminance).toBeLessThan(0.0065);
  });

  it("computes median luminance while ignoring outliers and exclusions", () => {
    // 5×1 strip: bytes [10, 20, 20, 20, 255]; median is byte 20 (~0.0070).
    const pixels = new Uint8Array(5 * 4);
    const greys = [10, 20, 20, 20, 255];
    greys.forEach((v, i) => pixels.set([v, v, v, 255], i * 4));
    const image = { width: 5, height: 1, pixels };

    const median = medianLuminance(image, { include: rect(0, 0, 5, 1), exclude: [] });
    const withoutBright = medianLuminance(image, {
      include: rect(0, 0, 5, 1),
      exclude: [rect(4, 0, 5, 1)],
    });

    expect(median).toBeCloseTo(0.006995, 5);
    expect(withoutBright).toBeCloseTo(0.006995, 5);
  });
});

describe("edgeScanlines and maxLuminanceStep", () => {
  const zones = {
    viewport: { width: 1000, height: 800 },
    column: rect(100, 20, 900, 2000),
    flyBottom: 200,
    wordmark: rect(100, 230, 560, 420),
    stripe: rect(100, 460, 900, 468),
  };

  it("builds scanlines crossing fly-to-floor, gutter-to-floor, and wordmark-to-floor edges", () => {
    const lines = edgeScanlines(zones);
    const edges = new Set(lines.map((line) => line.edge));

    expect(edges).toEqual(new Set(["fly-floor", "gutter-floor", "wordmark-floor"]));
    expect(lines.some((line) => line.edge === "fly-floor" && line.start < 200 && line.end > 200)).toBe(true);
    expect(lines.some((line) => line.edge === "gutter-floor" && line.start < 100 && line.end > 100)).toBe(true);
    expect(lines.some((line) => line.edge === "gutter-floor" && line.start < 900 && line.end > 900)).toBe(true);
    expect(lines.some((line) => line.edge === "wordmark-floor" && line.axis === "x" && line.start < 560 && line.end > 560)).toBe(true);
    expect(lines.some((line) => line.edge === "wordmark-floor" && line.axis === "y" && line.start < 230 && line.end > 230)).toBe(true);
  });

  it("omits fly and wordmark scanlines once scrolled into the feed, keeping gutters", () => {
    const scrolled = {
      ...zones,
      flyBottom: -300,
      wordmark: rect(100, -270, 560, -80),
      stripe: rect(100, -40, 900, -32),
    };
    const edges = new Set(edgeScanlines(scrolled).map((line) => line.edge));

    expect(edges).toEqual(new Set(["gutter-floor"]));
  });

  it("finds the largest luminance difference between pixels 4px apart along a scanline", () => {
    // 10×1 row: first 5 pixels dark (byte 10), next 5 pixels bright (byte 80).
    const pixels = new Uint8Array(10 * 4);
    for (let x = 0; x < 10; x += 1) {
      const v = x < 5 ? 10 : 80;
      pixels.set([v, v, v, 255], x * 4);
    }
    const image = { width: 10, height: 1, pixels };

    const step = maxLuminanceStep(image, {
      edge: "gutter-floor",
      axis: "x",
      fixed: 0,
      start: 0,
      end: 9,
    });

    expect(step.diff).toBeGreaterThan(maxEdgeLuminanceStep);
    expect(step.x).toBeGreaterThanOrEqual(1);
    expect(step.x).toBeLessThanOrEqual(8);
    expect(step.y).toBe(0);
  });

  it("reports zero step on a uniform scanline", () => {
    const pixels = new Uint8Array(10 * 4);
    for (let i = 0; i < 10; i += 1) pixels.set([18, 18, 18, 255], i * 4);
    const image = { width: 10, height: 1, pixels };

    const step = maxLuminanceStep(image, {
      edge: "fly-floor",
      axis: "x",
      fixed: 0,
      start: 0,
      end: 9,
    });

    expect(step.diff).toBe(0);
  });
});

describe("rigPins", () => {
  const stateAt = (seconds: number) => rigStateAt(seconds * 1000, "show");

  it("reads in program order: each look's hold, its converge peak, then its rolling dark change into the next", () => {
    expect(rigPins.map((pin) => pin.label)).toEqual([
      "Red room",
      "Red room converge",
      "Red room → Cyan cut",
      "Cyan cut",
      "Cyan cut converge",
      "Cyan cut → Violet haze",
      "Violet haze",
      "Violet haze converge",
      "Violet haze → Green rig",
      "Green rig",
      "Green rig converge",
      "Green rig → Acid split",
      "Acid split",
      "Acid split converge",
      "Acid split → Cold",
      "Cold",
      "Cold converge",
      "Cold → Red room",
    ]);
  });

  it("pins every converge where the show program has every beam gathered at the peak of a full phrase arc", () => {
    const converges = rigPins.filter((pin) => pin.kind === "converge");

    expect(converges.map((pin) => pin.look)).toEqual(looks.map((look) => look.id));
    for (const pin of converges) {
      const state = stateAt(pin.seconds);
      expect(state.look.current).toBe(pin.look);
      expect(state.cue.current).toBe("converge");
      expect(state.arc).toBe(1);
      expect(state.heads.every((head) => head.converge === 1)).toBe(true);
      expect(state.heads.every((head) => head.intensity === 1)).toBe(true);
    }
  });

  it("pins every hold where the show program is fully on that look", () => {
    const holds = rigPins.filter((pin) => pin.kind === "hold");

    expect(holds.map((pin) => pin.look)).toEqual(looks.map((look) => look.id));
    for (const pin of holds) {
      const { look } = stateAt(pin.seconds);
      expect(look.current).toBe(pin.look);
      expect(look.change).toBe(0);
    }
  });

  it("pins every change at the midpoint of the show program's rolling dark change between the pair", () => {
    const changes = rigPins.filter((pin) => pin.kind === "change");

    expect(changes.map((pin) => pin.from)).toEqual(looks.map((look) => look.id));
    for (const pin of changes) {
      const { look } = stateAt(pin.seconds);
      expect(look.current).toBe(pin.from);
      expect(look.next).toBe(pin.to);
      // `change` rises linearly across the last 8 bars, so its midpoint is 0.5.
      expect(look.change).toBeCloseTo(0.5, 5);
    }
  });

  it("stays inside one 18 minute cycle", () => {
    for (const pin of rigPins) {
      expect(pin.seconds).toBeGreaterThanOrEqual(0);
      expect(pin.seconds).toBeLessThan(1080);
    }
  });
});
