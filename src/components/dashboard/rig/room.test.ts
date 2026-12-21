import {
  aimedPan,
  computeRoom,
  convergedPan,
  restingTiltDeg,
  tiltUpstageWeight,
  convergeReachPx,
  flyFeatherPx,
  heroRowCount,
  ledWallSections,
  maxRoomBattens,
  maxRoomHeads,
  maxRoomLenses,
  zoneInsetPx,
  type Batten,
} from "./room";
import {
  desktopViewport,
  desktopZones,
  laptopViewport,
  laptopZones,
  phoneViewport,
  phoneZones,
  standardLayouts,
} from "./room-fixtures";
import type { RigZones } from "./zones";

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

describe("battens", () => {
  const lgCases = [
    { label: "1440x900", viewport: desktopViewport, zones: desktopZones },
    { label: "1024x768", viewport: laptopViewport, zones: laptopZones },
  ];
  const sideOf = (battens: readonly Batten[], side: Batten["side"]) =>
    battens.filter((batten) => batten.side === side);

  it("hangs none below lg", () => {
    const room = computeRoom(phoneViewport, phoneZones);
    expect(room.battens).toHaveLength(0);
  });

  it("hangs one batten from each end of every truss row at lg and up, all on screen", () => {
    for (const { label, viewport, zones } of lgCases) {
      const room = computeRoom(viewport, zones);

      expect(room.battens, label).toHaveLength(12);
      expect(room.battens.length, label).toBeLessThanOrEqual(maxRoomBattens);
      expect(maxRoomBattens).toBe(12);
      for (const side of ["left", "right"] as const) {
        expect(sideOf(room.battens, side).map((batten) => batten.row), `${label} ${side}`).toEqual([
          0, 1, 2, 3, 4, 5,
        ]);
      }
      for (const batten of room.battens) {
        const row = room.rows[batten.row]!;
        expect(batten.top, `${label} row ${batten.row} ${batten.side}`).toBe(row.y + row.halfChord);
        expect(batten.scale).toBe(row.scale);
        expect(batten.depth).toBe(row.depth);
        expect(batten.x, `${label} row ${batten.row} ${batten.side} on screen`).toBeGreaterThan(0);
        expect(batten.x, `${label} row ${batten.row} ${batten.side} on screen`).toBeLessThan(viewport.width);
        expect(batten.bottom).toBeGreaterThan(batten.top);
      }
    }
  });

  it("recedes toward the vanishing point: each side's battens get closer to its center, shorter and deeper", () => {
    for (const { label, viewport, zones } of lgCases) {
      const room = computeRoom(viewport, zones);
      for (const side of ["left", "right"] as const) {
        const battens = sideOf(room.battens, side);
        for (let i = 1; i < battens.length; i += 1) {
          const front = battens[i - 1]!;
          const back = battens[i]!;
          const where = `${label} ${side} row ${back.row}`;
          expect(Math.abs(back.x - room.vanish.x), where).toBeLessThan(
            Math.abs(front.x - room.vanish.x),
          );
          expect(back.bottom - back.top, where).toBeLessThan(front.bottom - front.top);
          expect(back.depth, where).toBeGreaterThan(front.depth);
        }
      }
    }
  });

  it("puts the front row's battens at the outer edges, longest of all", () => {
    for (const { label, viewport, zones } of lgCases) {
      const room = computeRoom(viewport, zones);
      const [left] = sideOf(room.battens, "left");
      const [right] = sideOf(room.battens, "right");

      expect(left!.x, label).toBe(12);
      expect(right!.x, label).toBe(viewport.width - 12);
      const longest = Math.max(...room.battens.map((batten) => batten.bottom - batten.top));
      expect(left!.bottom - left!.top, label).toBe(longest);
      expect(right!.bottom - right!.top, label).toBe(longest);
    }
  });

  it("runs the front battens down the open gutters, at most one per 48px, never into the content column", () => {
    for (const { label, viewport, zones } of lgCases) {
      const room = computeRoom(viewport, zones);
      const gutter = {
        left: zones.column.left,
        right: viewport.width - zones.column.right,
      };
      for (const side of ["left", "right"] as const) {
        const inGutter = sideOf(room.battens, side).filter((batten) => batten.inGutter);
        const where = `${label} ${side}`;

        expect(inGutter.length, where).toBeGreaterThan(0);
        expect(inGutter.length, where).toBeLessThanOrEqual(Math.floor(gutter[side] / 48));
        // Gutter battens are the front rows, with no gap.
        expect(inGutter.map((batten) => batten.row), where).toEqual(
          Array.from({ length: inGutter.length }, (_, i) => i),
        );
        inGutter.forEach((batten, i) => {
          if (i > 0) {
            expect(Math.abs(batten.x - inGutter[i - 1]!.x), where).toBeGreaterThanOrEqual(48);
          }
          const clearance =
            side === "left" ? zones.column.left - batten.x : batten.x - zones.column.right;
          expect(clearance, where).toBeGreaterThanOrEqual(36);
          expect(batten.bottom, `${where} runs below the fly space`).toBeGreaterThan(zones.stageBottom);
        });
      }
    }
  });

  it("fits exactly one front batten in each 48px gutter at 1024", () => {
    const room = computeRoom(laptopViewport, laptopZones);
    for (const side of ["left", "right"] as const) {
      expect(
        sideOf(room.battens, side).filter((batten) => batten.inGutter),
        side,
      ).toHaveLength(1);
    }
  });

  it("ends every batten that is not in a gutter at or above the bottom of the fly space", () => {
    for (const { label, viewport, zones } of lgCases) {
      const room = computeRoom(viewport, zones);
      for (const batten of room.battens.filter((b) => !b.inGutter)) {
        expect(batten.bottom, `${label} row ${batten.row} ${batten.side}`).toBeLessThanOrEqual(
          zones.stageBottom,
        );
      }
    }
  });

  it("hangs no gutter battens before the content column is measured, and still places one per row end", () => {
    const unmeasured: RigZones = {
      ...desktopZones,
      column: { left: 0, top: 0, right: 0, bottom: 0 },
    };
    const room = computeRoom(desktopViewport, unmeasured);
    expect(room.battens).toHaveLength(12);
    expect(room.battens.some((batten) => batten.inGutter)).toBe(false);
  });
});

describe("converged aim", () => {
  const target = { x: 400, y: 500 };
  const degrees = (radians: number) => (radians * 180) / Math.PI;

  it("keeps the program's pan at weight 0", () => {
    expect(convergedPan(12.5, 0, { x: 100, y: 40 }, target)).toBe(12.5);
    expect(convergedPan(-30, 0, { x: 900, y: 40 }, target)).toBe(-30);
  });

  it("points exactly at the target at weight 1, whatever the pan was", () => {
    const head = { x: 100, y: 40 };
    const expected = degrees(Math.atan2(300, 460));
    expect(convergedPan(-25, 1, head, target)).toBeCloseTo(expected, 9);
    expect(convergedPan(40, 1, head, target)).toBeCloseTo(expected, 9);
    // A head left of the target aims right; a head right of it aims left; one straight above aims straight down.
    expect(convergedPan(0, 1, head, target)).toBeGreaterThan(0);
    expect(convergedPan(0, 1, { x: 900, y: 40 }, target)).toBeLessThan(0);
    expect(convergedPan(17, 1, { x: 400, y: 40 }, target)).toBeCloseTo(0, 9);
  });

  it("slides from the program's pan to the aim without overshooting", () => {
    const head = { x: 100, y: 40 };
    const aim = convergedPan(0, 1, head, target);
    let last = -10;
    for (let w = 0; w <= 20; w += 1) {
      const pan = convergedPan(-10, w / 20, head, target);
      expect(pan).toBeGreaterThanOrEqual(last);
      expect(pan).toBeLessThanOrEqual(aim + 1e-9);
      last = pan;
    }
    expect(last).toBeCloseTo(aim, 9);
  });

  it("aims at the converge point from every head at each standard width", () => {
    for (const { label, viewport, zones } of standardLayouts) {
      const room = computeRoom(viewport, zones);
      for (const head of room.heads) {
        const pan = convergedPan(0, 1, head, room.convergePoint);
        // Walking along the beam from the head reaches the target.
        const reach = (room.convergePoint.y - head.y) / Math.cos((pan * Math.PI) / 180);
        expect(head.x + reach * Math.sin((pan * Math.PI) / 180), `${label} head ${head.row}/${head.index}`).toBeCloseTo(
          room.convergePoint.x,
          6,
        );
      }
    }
  });
});

describe("tilt upstage", () => {
  it("leans nothing at or below a row's resting tilt, about 60% at the tilt wave's 30° peak, and rises steadily between", () => {
    restingTiltDeg.forEach((rest, row) => {
      for (const tilt of [rest, rest - 5, 0, -10, Number.NaN]) {
        expect(tiltUpstageWeight(tilt, row), `row ${row} tilt ${tilt}`).toBe(0);
      }
      expect(tiltUpstageWeight(30, row), `row ${row}`).toBeCloseTo(0.6, 9);
      let last = 0;
      for (let tilt = rest + 0.5; tilt <= 30; tilt += 0.5) {
        const weight = tiltUpstageWeight(tilt, row);
        expect(weight, `row ${row} tilt ${tilt}`).toBeGreaterThan(last);
        last = weight;
      }
      for (const tilt of [30, 45, 90, 180]) {
        expect(tiltUpstageWeight(tilt, row), `row ${row} tilt ${tilt}`).toBeLessThanOrEqual(1);
      }
    });
  });

  it("barely moves for the ±3° wobble of the fan and cross around rest, so those moves look as they do today", () => {
    restingTiltDeg.forEach((rest, row) => {
      expect(tiltUpstageWeight(rest + 3, row), `row ${row}`).toBeLessThan(0.03);
    });
  });
});

describe("aimed pan", () => {
  const pans = [-30, -12.5, 0, 7, 24];
  const converges = [0, 0.25, 0.6, 1];
  const degrees = (radians: number) => (radians * 180) / Math.PI;
  const anglePast = (pan: number, head: { x: number; y: number }, target: { x: number; y: number }) =>
    Math.abs(pan - degrees(Math.atan2(target.x - head.x, target.y - head.y)));

  it("points where the converge alone would at or below the row's resting tilt, for every head at every width", () => {
    for (const { label, viewport, zones } of standardLayouts) {
      const room = computeRoom(viewport, zones);
      for (const placed of room.heads) {
        const rest = restingTiltDeg[placed.row]!;
        for (const tilt of [rest, rest - 4, 0, -10]) {
          for (const pan of pans) {
            for (const converge of converges) {
              expect(aimedPan({ pan, tilt, converge }, placed, room), `${label} ${placed.row}/${placed.index}`).toBe(
                convergedPan(pan, converge, placed, room.convergePoint),
              );
            }
          }
        }
      }
    }
  });

  it("meets exactly at the converge point at full converge, however far the head is tilted", () => {
    for (const { label, viewport, zones } of standardLayouts) {
      const room = computeRoom(viewport, zones);
      for (const placed of room.heads) {
        const want = degrees(Math.atan2(room.convergePoint.x - placed.x, room.convergePoint.y - placed.y));
        for (let tilt = 0; tilt <= 30; tilt += 2.5) {
          for (const pan of pans) {
            expect(aimedPan({ pan, tilt, converge: 1 }, placed, room), `${label} ${placed.row}/${placed.index}`).toBeCloseTo(
              want,
              9,
            );
          }
        }
      }
    }
  });

  it("closes the gap to the vanishing point by 60% at the tilt wave's peak, leaving 40% of it", () => {
    for (const { label, viewport, zones } of standardLayouts) {
      const room = computeRoom(viewport, zones);
      for (const placed of room.heads) {
        const toVanish = degrees(Math.atan2(room.vanish.x - placed.x, room.vanish.y - placed.y));
        for (const pan of pans) {
          if (Math.abs(pan - toVanish) < 1e-6) continue;
          const rest = restingTiltDeg[placed.row]!;
          const before = anglePast(aimedPan({ pan, tilt: rest, converge: 0 }, placed, room), placed, room.vanish);
          const after = anglePast(aimedPan({ pan, tilt: 30, converge: 0 }, placed, room), placed, room.vanish);
          expect(after / before, `${label} ${placed.row}/${placed.index} pan ${pan}`).toBeCloseTo(0.4, 9);
        }
      }
    }
  });

  it("hangs every head above the vanishing point, so a beam swung upstage still points down into the room", () => {
    for (const { label, viewport, zones } of standardLayouts) {
      const room = computeRoom(viewport, zones);
      for (const placed of room.heads) {
        expect(room.vanish.y, `${label} ${placed.row}/${placed.index}`).toBeGreaterThan(placed.y);
        expect(Math.abs(aimedPan({ pan: 0, tilt: 30, converge: 0 }, placed, room))).toBeLessThan(90);
      }
    }
  });
});

describe("converge point", () => {
  it("sits at the wordmark's horizontal center, in the open zone, and puts the fixtures' points at 250, 195 and 132", () => {
    const expectedY = { "1440x900": 250, "1024x768": 195, "375x812": 132 } as const;
    for (const { label, viewport, zones } of standardLayouts) {
      const room = computeRoom(viewport, zones);
      const wordmarkCenter = 0.5 * (zones.wordmark.left + zones.wordmark.right);
      expect(room.convergePoint.x, label).toBe(wordmarkCenter);
      expect(room.convergePoint.y, label).toBeCloseTo(expectedY[label], 6);
    }
  });

  it("keeps its crossing above where the fly-to-floor feather begins, so the 4px step below never sees it", () => {
    for (const { label, viewport, zones } of standardLayouts) {
      const room = computeRoom(viewport, zones);
      const stage = Math.max(zones.stageBottom, 120);
      expect(room.convergePoint.y, label).toBeGreaterThan(0);
      expect(
        room.convergePoint.y + convergeReachPx,
        label,
      ).toBeLessThanOrEqual(zones.stageBottom - zoneInsetPx - flyFeatherPx(stage));
    }
  });

  it("sits below every hero head, so every aim points down", () => {
    for (const { label, viewport, zones } of standardLayouts) {
      const room = computeRoom(viewport, zones);
      for (const head of room.heads) {
        expect(room.convergePoint.y, `${label} head ${head.row}/${head.index}`).toBeGreaterThan(head.y);
        expect(convergedPan(0, 1, head, room.convergePoint)).toBeGreaterThan(-90);
      }
    }
  });

  it("stays below the lowest head even where the fly space is too short to clear it", () => {
    const short = { ...phoneZones, flyBottom: 130, stageBottom: 130 };
    const room = computeRoom(phoneViewport, short);
    const lowest = Math.max(...room.heads.map((head) => head.y));
    expect(room.convergePoint.y).toBeGreaterThanOrEqual(lowest + 24);
  });

  it("uses the fallback vanish x without a wordmark, and does not move on scroll", () => {
    const noWordmark = { ...desktopZones, wordmark: { left: 0, top: 0, right: 0, bottom: 0 } };
    const room = computeRoom(desktopViewport, noWordmark);
    expect(room.convergePoint.x).toBe(room.vanish.x);
    for (const { label, viewport, zones } of standardLayouts) {
      const rest = computeRoom(viewport, zones);
      const scrolled = computeRoom(viewport, {
        ...zones,
        flyBottom: zones.flyBottom - 300,
        wordmark: { ...zones.wordmark, top: zones.wordmark.top - 300, bottom: zones.wordmark.bottom - 300 },
      });
      expect(scrolled.convergePoint, label).toEqual(rest.convergePoint);
    }
  });
});

describe("LED wall", () => {
  const desktopLayouts = standardLayouts.filter((layout) => layout.viewport.width >= 1024);

  it("hangs four sections at 1440x900 and 1024x768 and none on a phone", () => {
    for (const { label, viewport, zones } of standardLayouts) {
      const room = computeRoom(viewport, zones);
      expect(room.ledWall, label).toHaveLength(label === "375x812" ? 0 : ledWallSections);
    }
    expect(ledWallSections).toBe(4);
  });

  it("makes four equal 2:1 landscape rectangles at row 1's scale and depth", () => {
    for (const { label, viewport, zones } of desktopLayouts) {
      const room = computeRoom(viewport, zones);
      const [first] = room.ledWall;
      for (const [index, section] of room.ledWall.entries()) {
        const width = section.right - section.left;
        const height = section.bottom - section.top;
        expect(section.index, label).toBe(index);
        expect(width, label).toBeCloseTo(2 * height, 6);
        expect(width, label).toBeCloseTo(first!.right - first!.left, 6);
        expect(section.top, label).toBeCloseTo(first!.top, 6);
        expect(section.scale, label).toBe(room.rows[1]!.scale);
        expect(section.depth, label).toBe(room.rows[1]!.depth);
      }
    }
  });

  it("spaces the sections evenly, with gaps about a third of a section's width", () => {
    for (const { label, viewport, zones } of desktopLayouts) {
      const { ledWall } = computeRoom(viewport, zones);
      const width = ledWall[0]!.right - ledWall[0]!.left;
      for (let i = 1; i < ledWall.length; i += 1) {
        expect(ledWall[i]!.left - ledWall[i - 1]!.right, label).toBeCloseTo(width / 3, 6);
      }
    }
  });

  it("centers the band on truss row 1, which in perspective is not the viewport's center", () => {
    for (const { label, viewport, zones } of desktopLayouts) {
      const room = computeRoom(viewport, zones);
      const row1 = room.rows[1]!;
      const band = (room.ledWall[0]!.left + room.ledWall.at(-1)!.right) / 2;
      expect(band, label).toBeCloseTo((row1.left + row1.right) / 2, 6);
      expect(Math.abs(band - viewport.width / 2), label).toBeGreaterThan(50);
    }
  });

  it("hangs just below row 1's hero heads and ends above the fly space's feather, inside the viewport", () => {
    for (const { label, viewport, zones } of desktopLayouts) {
      const room = computeRoom(viewport, zones);
      const lowestRow1Head = Math.max(...room.heads.filter((h) => h.row === 1).map((h) => h.y));
      const feather = zones.stageBottom - zoneInsetPx - flyFeatherPx(Math.max(zones.stageBottom, 120));
      for (const section of room.ledWall) {
        expect(section.top, label).toBeGreaterThan(lowestRow1Head);
        expect(section.top, label).toBeLessThan(lowestRow1Head + 12);
        expect(section.bottom, label).toBeLessThanOrEqual(feather);
        expect(section.left, label).toBeGreaterThanOrEqual(0);
        expect(section.right, label).toBeLessThanOrEqual(viewport.width);
      }
    }
  });

  it("keeps the band inside row 1's span, shrinking the sections when the viewport is narrow", () => {
    // A tall viewport with a short column leaves room for big sections; a narrow one does not.
    const narrow = { width: 1024, height: 768 };
    const tall = { ...laptopZones, flyBottom: 900, stageBottom: 900 };
    const room = computeRoom(narrow, tall);
    const row1 = room.rows[1]!;
    expect(room.ledWall).toHaveLength(4);
    expect(room.ledWall[0]!.left).toBeGreaterThanOrEqual(Math.max(row1.left, 0));
    expect(room.ledWall.at(-1)!.right).toBeLessThanOrEqual(Math.min(row1.right, narrow.width));
    for (const section of room.ledWall) {
      expect(section.right - section.left).toBeCloseTo(2 * (section.bottom - section.top), 6);
    }
  });

  it("hangs no wall where the fly space is too short for a readable section", () => {
    const short = { ...desktopZones, flyBottom: 250, stageBottom: 250 };
    expect(computeRoom(desktopViewport, short).ledWall).toEqual([]);
  });

  it("puts the converge point in front of one section at 1440x900", () => {
    const room = computeRoom(desktopViewport, desktopZones);
    const inside = room.ledWall.filter(
      (s) =>
        room.convergePoint.x >= s.left &&
        room.convergePoint.x <= s.right &&
        room.convergePoint.y >= s.top &&
        room.convergePoint.y <= s.bottom,
    );
    expect(inside).toHaveLength(1);
  });

  it("does not move on scroll", () => {
    for (const { label, viewport, zones } of standardLayouts) {
      const rest = computeRoom(viewport, zones);
      const scrolled = computeRoom(viewport, {
        ...zones,
        flyBottom: zones.flyBottom - 300,
        wordmark: { ...zones.wordmark, top: zones.wordmark.top - 300, bottom: zones.wordmark.bottom - 300 },
      });
      expect(scrolled.ledWall, label).toEqual(rest.ledWall);
    }
  });
});
