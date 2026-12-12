import { deflateSync } from "node:zlib";

import { brightest, checkRegions, decodePng, type Rect } from "./rig-ceilings-plan";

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
