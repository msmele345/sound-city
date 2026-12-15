import { computeRoom, heroRowCount, maxRoomHeads, maxRoomLenses } from "./room";
import type { RigZones } from "./zones";

const desktopViewport = { width: 1440, height: 900 };
const desktopZones: RigZones = {
  column: { left: 144, top: 32, right: 1296, bottom: 2400 },
  flyBottom: 410,
  stageBottom: 410,
  wordmark: { left: 144, top: 438, right: 660, bottom: 550 },
  stripe: { left: 144, top: 574, right: 1296, bottom: 582 },
  body: { top: 0, height: 2400 },
};

const laptopViewport = { width: 1024, height: 768 };
const laptopZones: RigZones = {
  column: { left: 48, top: 32, right: 976, bottom: 2200 },
  flyBottom: 355,
  stageBottom: 355,
  wordmark: { left: 48, top: 383, right: 540, bottom: 485 },
  stripe: { left: 48, top: 509, right: 976, bottom: 517 },
  body: { top: 0, height: 2200 },
};

const phoneViewport = { width: 375, height: 812 };
const phoneZones: RigZones = {
  column: { left: 20, top: 32, right: 355, bottom: 2400 },
  flyBottom: 292,
  stageBottom: 292,
  wordmark: { left: 20, top: 320, right: 355, bottom: 376 },
  stripe: { left: 20, top: 400, right: 355, bottom: 408 },
  body: { top: 0, height: 2400 },
};

describe("room geometry", () => {
  it("places the vanishing point at the center of the wordmark box, anchored at scroll 0", () => {
    const room = computeRoom(desktopViewport, desktopZones);

    expect(room.vanish).toEqual({ x: 402, y: 494 });

    // Scrolling moves viewport rects up by scrollY, while stageBottom stays at scroll 0.
    const scrolledZones: RigZones = {
      ...desktopZones,
      flyBottom: desktopZones.flyBottom - 300,
      wordmark: {
        ...desktopZones.wordmark,
        top: desktopZones.wordmark.top - 300,
        bottom: desktopZones.wordmark.bottom - 300,
      },
    };
    const scrolledRoom = computeRoom(desktopViewport, scrolledZones);
    expect(scrolledRoom.vanish).toEqual(room.vanish);
  });

  it("places 6 receding truss rows at lg and up, 4 below, with the front row past both viewport edges", () => {
    const cases = [
      { label: "1440x900", viewport: desktopViewport, zones: desktopZones, expectedRows: 6 },
      { label: "1024x768", viewport: laptopViewport, zones: laptopZones, expectedRows: 6 },
      { label: "375x812", viewport: phoneViewport, zones: phoneZones, expectedRows: 4 },
    ];

    for (const { label, viewport, zones, expectedRows } of cases) {
      const room = computeRoom(viewport, zones);
      expect(room.rows, label).toHaveLength(expectedRows);
      expect(room.rows.map((r) => r.index), label).toEqual(
        Array.from({ length: expectedRows }, (_, i) => i),
      );

      // Front row runs off both viewport edges.
      const front = room.rows[0]!;
      expect(front.left, `${label} front left`).toBeLessThan(0);
      expect(front.right, `${label} front right`).toBeGreaterThan(viewport.width);
      expect(front.depth, `${label} front depth`).toBe(0);
      expect(room.rows.at(-1)!.depth, `${label} back depth`).toBe(1);

      // Rows descend toward the vanishing point, getting closer together and narrower with depth.
      const gaps: number[] = [];
      for (let i = 1; i < room.rows.length; i += 1) {
        const prev = room.rows[i - 1]!;
        const curr = room.rows[i]!;
        expect(curr.y, `${label} row ${i} below row ${i - 1}`).toBeGreaterThan(prev.y);
        expect(curr.y, `${label} row ${i} above vanish`).toBeLessThan(room.vanish.y);
        expect(curr.right - curr.left, `${label} row ${i} narrower`).toBeLessThan(
          prev.right - prev.left,
        );
        expect(curr.depth, `${label} row ${i} depth increases`).toBeGreaterThan(prev.depth);
        gaps.push(curr.y - prev.y);
      }
      for (let i = 1; i < gaps.length; i += 1) {
        expect(gaps[i]!, `${label} gap ${i} shrinks`).toBeLessThan(gaps[i - 1]!);
      }
    }
  });

  it("runs 5 to 7 spines front to back that all converge at the vanishing point", () => {
    const cases = [
      { label: "1440x900", viewport: desktopViewport, zones: desktopZones },
      { label: "1024x768", viewport: laptopViewport, zones: laptopZones },
      { label: "375x812", viewport: phoneViewport, zones: phoneZones },
    ];

    for (const { label, viewport, zones } of cases) {
      const room = computeRoom(viewport, zones);
      const front = room.rows[0]!;
      const back = room.rows.at(-1)!;

      expect(room.spines.length, `${label} spine count`).toBeGreaterThanOrEqual(5);
      expect(room.spines.length, `${label} spine count`).toBeLessThanOrEqual(7);

      for (let i = 0; i < room.spines.length; i += 1) {
        const spine = room.spines[i]!;
        expect(spine.start.y, `${label} spine ${i} start y`).toBeCloseTo(front.y, 5);
        expect(spine.end.y, `${label} spine ${i} end y`).toBeCloseTo(back.y, 5);
        expect(spine.start.x).toBeGreaterThanOrEqual(front.left - 1e-6);
        expect(spine.start.x).toBeLessThanOrEqual(front.right + 1e-6);

        // Extending the spine from start through end meets the vanishing point.
        const dx = spine.end.x - spine.start.x;
        const dy = spine.end.y - spine.start.y;
        const vx = room.vanish.x - spine.start.x;
        const vy = room.vanish.y - spine.start.y;
        const cross = dx * vy - dy * vx;
        const scale = Math.hypot(dx, dy) * Math.hypot(vx, vy);
        expect(Math.abs(cross) / scale, `${label} spine ${i} collinear with vanish`).toBeLessThan(1e-6);

        if (i > 0) {
          expect(spine.start.x).toBeGreaterThan(room.spines[i - 1]!.start.x);
        }
      }
    }
  });

  it("lays one horizontal strip along the lower chord of every truss row, and none on the spines", () => {
    const cases = [
      { label: "1440x900", viewport: desktopViewport, zones: desktopZones, rows: 6 },
      { label: "1024x768", viewport: laptopViewport, zones: laptopZones, rows: 6 },
      { label: "375x812", viewport: phoneViewport, zones: phoneZones, rows: 4 },
    ];

    for (const { label, viewport, zones, rows } of cases) {
      const room = computeRoom(viewport, zones);

      expect(room.rows, `${label} rows`).toHaveLength(rows);
      expect(room.strips, `${label} one strip per row`).toHaveLength(rows);

      room.strips.forEach((strip, i) => {
        const row = room.rows[i]!;
        expect(strip.left, `${label} strip ${i} left`).toBe(row.left);
        expect(strip.right, `${label} strip ${i} right`).toBe(row.right);
        expect(strip.depth, `${label} strip ${i} depth`).toBe(row.depth);
        // The lower chord is just below the row's center line (y grows downward).
        expect(strip.y, `${label} strip ${i} below its row`).toBeGreaterThan(row.y);
        expect(strip.y, `${label} strip ${i} above the next row`).toBeLessThan(
          room.rows[i + 1]?.y ?? Number.POSITIVE_INFINITY,
        );
        if (i > 0) {
          expect(strip.depth, `${label} strip ${i} deeper than the one in front`).toBeGreaterThan(
            room.strips[i - 1]!.depth,
          );
        }
      });

      const front = room.strips[0]!;
      expect(front.left, `${label} front strip runs past the left edge`).toBeLessThan(0);
      expect(front.right, `${label} front strip runs past the right edge`).toBeGreaterThan(viewport.width);
    }
  });

  it("sits each strip on its row's lower chord, one chord half-height below the row", () => {
    const room = computeRoom(desktopViewport, desktopZones);
    room.rows.forEach((row, i) => {
      expect(room.strips[i]!.y - row.y).toBeCloseTo(row.halfChord, 9);
    });
    // Chords thin out with perspective: 5.2 px at the front, 5.2 / 3.25 at the back.
    expect(room.rows[0]!.halfChord).toBeCloseTo(5.2, 9);
    expect(room.rows.at(-1)!.halfChord).toBeCloseTo(1.6, 9);
  });

  it("falls back cleanly when the wordmark rect has not been measured yet", () => {
    const unmeasured: RigZones = {
      ...desktopZones,
      wordmark: { left: 0, top: 0, right: 0, bottom: 0 },
    };

    const room = computeRoom(desktopViewport, unmeasured);
    expect(room.vanish.x).toBe(desktopViewport.width * 0.5);
    expect(room.vanish.y).toBeGreaterThan(desktopZones.stageBottom);
    expect(room.rows).toHaveLength(6);
    expect(room.strips).toHaveLength(6);
  });
});

describe("hero heads and lenses", () => {
  const cases = [
    { label: "1440x900", viewport: desktopViewport, zones: desktopZones, heroRows: 2, lensRows: [2, 3, 4, 5] },
    { label: "1024x768", viewport: laptopViewport, zones: laptopZones, heroRows: 2, lensRows: [2, 3, 4, 5] },
    { label: "375x812", viewport: phoneViewport, zones: phoneZones, heroRows: 1, lensRows: [1, 2, 3] },
  ];

  it("hangs 8 hero heads on each of the front two rows at lg and up, and on the front row alone below", () => {
    for (const { label, viewport, zones, heroRows } of cases) {
      const room = computeRoom(viewport, zones);

      expect(heroRowCount(room.isDesktop), label).toBe(heroRows);
      expect(room.heads, label).toHaveLength(8 * heroRows);
      expect(room.heads.length, label).toBeLessThanOrEqual(maxRoomHeads);
      expect(maxRoomHeads).toBe(16);
      for (let row = 0; row < heroRows; row += 1) {
        const inRow = room.heads.filter((head) => head.row === row);
        expect(inRow.map((head) => head.index), `${label} row ${row}`).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
      }
    }
  });

  it("orders each row's heads left to right, all on screen", () => {
    for (const { label, viewport, zones } of cases) {
      const room = computeRoom(viewport, zones);
      for (const head of room.heads) {
        expect(head.x, `${label} row ${head.row} head ${head.index} on screen`).toBeGreaterThan(0);
        expect(head.x, `${label} row ${head.row} head ${head.index} on screen`).toBeLessThan(viewport.width);
        if (head.index > 0) {
          const left = room.heads.find((h) => h.row === head.row && h.index === head.index - 1)!;
          expect(head.x, `${label} row ${head.row} head ${head.index}`).toBeGreaterThan(left.x);
        }
      }
    }
  });

  it("spaces a row's heads evenly across the part of the row that shows", () => {
    for (const { label, viewport, zones } of cases) {
      const room = computeRoom(viewport, zones);
      for (const row of new Set(room.heads.map((head) => head.row))) {
        const xs = room.heads.filter((head) => head.row === row).map((head) => head.x);
        const gaps = xs.slice(1).map((x, i) => x - xs[i]!);
        for (const gap of gaps) expect(gap, `${label} row ${row}`).toBeCloseTo(gaps[0]!, 6);
      }
    }
  });

  it("hangs each head just under its row's lower chord, at the row's scale", () => {
    for (const { label, viewport, zones } of cases) {
      const room = computeRoom(viewport, zones);
      for (const head of room.heads) {
        const row = room.rows[head.row]!;
        expect(head.y, `${label} row ${head.row}`).toBeGreaterThan(row.y + row.halfChord);
        expect(head.y, `${label} row ${head.row}`).toBeLessThan(row.y + row.halfChord + 12);
        expect(head.scale).toBe(row.scale);
      }
    }
  });

  it("makes every head on a row without hero heads a lens: 32 at lg and up, 24 below", () => {
    for (const { label, viewport, zones, lensRows } of cases) {
      const room = computeRoom(viewport, zones);

      expect(room.lenses, label).toHaveLength(8 * lensRows.length);
      expect(room.lenses.length, label).toBeLessThanOrEqual(maxRoomLenses);
      expect(maxRoomLenses).toBe(32);
      expect([...new Set(room.lenses.map((lens) => lens.row))], label).toEqual(lensRows);

      const heroRows = new Set(room.heads.map((head) => head.row));
      for (const lens of room.lenses) expect(heroRows.has(lens.row), label).toBe(false);
    }
  });

  it("hangs each lens under its row's lower chord, left to right across the whole row, deeper and smaller toward the back", () => {
    for (const { label, viewport, zones } of cases) {
      const room = computeRoom(viewport, zones);
      let previous: (typeof room.lenses)[number] | null = null;
      for (const lens of room.lenses) {
        const row = room.rows[lens.row]!;
        expect(lens.y, `${label} row ${lens.row}`).toBeGreaterThan(row.y + row.halfChord);
        expect(lens.y, `${label} row ${lens.row}`).toBeLessThan(row.y + row.halfChord + 12);
        expect(lens.x, `${label} row ${lens.row}`).toBeGreaterThan(row.left);
        expect(lens.x, `${label} row ${lens.row}`).toBeLessThan(row.right);
        expect(lens.x, `${label} row ${lens.row} on screen`).toBeGreaterThan(0);
        expect(lens.x, `${label} row ${lens.row} on screen`).toBeLessThan(viewport.width);
        expect(lens.depth).toBe(row.depth);
        expect(lens.scale).toBe(row.scale);
        if (previous && previous.row === lens.row) expect(lens.x).toBeGreaterThan(previous.x);
        if (previous && previous.row !== lens.row) {
          expect(lens.depth, `${label} row ${lens.row} deeper`).toBeGreaterThan(previous.depth);
          expect(lens.scale, `${label} row ${lens.row} smaller`).toBeLessThan(previous.scale);
        }
        previous = lens;
      }
    }
  });
});
