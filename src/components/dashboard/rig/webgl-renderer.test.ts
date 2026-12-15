import { relativeLuminance } from "./color";
import { rigStateAt } from "./program";
import { createWebglRenderer, type RigFrame } from "./webgl-renderer";
import type { RigZones } from "./zones";

function createFakeGl() {
  let boundFbo: object | null = null;
  const draws: { pass: "bake" | "light"; program: object | null }[] = [];
  let activeProgram: object | null = null;
  const textureAllocations: { width: number; height: number }[] = [];
  const deleted = { programs: 0, framebuffers: 0, textures: 0 };
  const uniforms = new Map<string, number[]>();

  const gl = {
    VERTEX_SHADER: 0x8b31,
    FRAGMENT_SHADER: 0x8b30,
    COMPILE_STATUS: 0x8b81,
    LINK_STATUS: 0x8b82,
    TRIANGLES: 0x0004,
    FRAMEBUFFER: 0x8d40,
    COLOR_ATTACHMENT0: 0x8ce0,
    TEXTURE_2D: 0x0de1,
    TEXTURE0: 0x84c0,
    TEXTURE_MIN_FILTER: 0x2801,
    TEXTURE_MAG_FILTER: 0x2800,
    TEXTURE_WRAP_S: 0x2802,
    TEXTURE_WRAP_T: 0x2803,
    LINEAR: 0x2601,
    CLAMP_TO_EDGE: 0x812f,
    RGBA: 0x1908,
    RGBA8: 0x8058,
    UNSIGNED_BYTE: 0x1401,
    BLEND: 0x0be2,

    createShader: () => ({}),
    shaderSource: () => {},
    compileShader: () => {},
    getShaderParameter: () => true,
    deleteShader: () => {},

    createProgram: () => ({}),
    attachShader: () => {},
    linkProgram: () => {},
    getProgramParameter: () => true,
    deleteProgram: () => {
      deleted.programs += 1;
    },
    useProgram: (program: object | null) => {
      activeProgram = program;
    },
    getUniformLocation: (_program: object, name: string) => ({ name }),

    createTexture: () => ({}),
    bindTexture: () => {},
    texParameteri: () => {},
    texImage2D: (
      _target: number,
      _level: number,
      _internalFormat: number,
      width: number,
      height: number,
    ) => {
      textureAllocations.push({ width, height });
    },
    deleteTexture: () => {
      deleted.textures += 1;
    },
    activeTexture: () => {},

    createFramebuffer: () => ({}),
    bindFramebuffer: (_target: number, fbo: object | null) => {
      boundFbo = fbo;
    },
    framebufferTexture2D: () => {},
    deleteFramebuffer: () => {
      deleted.framebuffers += 1;
    },

    disable: () => {},
    viewport: () => {},
    uniform1i: (location: { name: string }, value: number) => {
      uniforms.set(location.name, [value]);
    },
    uniform1f: (location: { name: string }, value: number) => {
      uniforms.set(location.name, [value]);
    },
    uniform2f: () => {},
    uniform3f: (location: { name: string }, ...value: number[]) => {
      uniforms.set(location.name, value);
    },
    uniform3fv: (location: { name: string }, value: ArrayLike<number>) => {
      uniforms.set(location.name, Array.from(value));
    },
    uniform4f: () => {},
    uniform4fv: (location: { name: string }, value: ArrayLike<number>) => {
      uniforms.set(location.name, Array.from(value));
    },
    uniform1fv: (location: { name: string }, value: ArrayLike<number>) => {
      uniforms.set(location.name, Array.from(value));
    },

    drawArrays: () => {
      draws.push({ pass: boundFbo ? "bake" : "light", program: activeProgram });
    },
    getExtension: () => ({ loseContext: () => {} }),
  };

  return { gl, draws, textureAllocations, deleted, uniforms };
}

function makeCanvas(width: number, height: number, gl: unknown) {
  return {
    width,
    height,
    getContext: () => gl,
  } as unknown as HTMLCanvasElement;
}

const phoneZones: RigZones = {
  column: { left: 20, top: 32, right: 355, bottom: 2400 },
  flyBottom: 292,
  stageBottom: 292,
  wordmark: { left: 20, top: 320, right: 355, bottom: 376 },
  stripe: { left: 20, top: 400, right: 355, bottom: 408 },
  body: { top: 0, height: 2400 },
};
const phoneFrame = { zones: phoneZones, viewport: { width: 375, height: 812 } };

const baseZones: RigZones = {
  column: { left: 144, top: 32, right: 1296, bottom: 2400 },
  flyBottom: 410,
  stageBottom: 410,
  wordmark: { left: 144, top: 438, right: 660, bottom: 550 },
  stripe: { left: 144, top: 574, right: 1296, bottom: 582 },
  body: { top: 0, height: 2400 },
};

function makeFrame(
  epochMs: number,
  overrides: Partial<RigFrame> = {},
): RigFrame {
  return {
    state: rigStateAt(epochMs, "show"),
    zones: baseZones,
    master: 1,
    viewport: { width: 1440, height: 900 },
    scale: 0.5,
    ...overrides,
  };
}

describe("WebGL renderer bake pass", () => {
  it("bakes the room mask once on mount, then reuses it across animation and scroll frames", () => {
    const fake = createFakeGl();
    const canvas = makeCanvas(720, 450, fake.gl);
    const renderer = createWebglRenderer(canvas)!;
    expect(renderer).not.toBeNull();

    renderer.draw(makeFrame(90_000));
    expect(fake.draws.map((d) => d.pass)).toEqual(["bake", "light"]);
    expect(fake.textureAllocations).toEqual([{ width: 720, height: 450 }]);

    // Advancing time changes state, not static room geometry: no re-bake.
    renderer.draw(makeFrame(90_500));
    renderer.draw(makeFrame(200_000));
    // Scrolling moves flyBottom/wordmark together while stageBottom stays fixed: no re-bake,
    // even with fractional scrollY / sub-pixel getBoundingClientRect jitter.
    renderer.draw(
      makeFrame(200_500, {
        zones: {
          ...baseZones,
          flyBottom: baseZones.flyBottom - 300.25,
          stageBottom: baseZones.stageBottom + 0.02,
          wordmark: {
            ...baseZones.wordmark,
            top: baseZones.wordmark.top - 300.2,
            bottom: baseZones.wordmark.bottom - 300.2,
          },
        },
      }),
    );

    expect(fake.draws.map((d) => d.pass)).toEqual([
      "bake",
      "light",
      "light",
      "light",
      "light",
    ]);
    expect(fake.textureAllocations).toHaveLength(1);
    renderer.dispose();
    expect(fake.deleted.framebuffers).toBeGreaterThanOrEqual(1);
    expect(fake.deleted.textures).toBeGreaterThanOrEqual(1);
    expect(fake.deleted.programs).toBeGreaterThanOrEqual(2);
  });

  it("re-bakes on resize and after context restore", () => {
    const fake = createFakeGl();
    const canvas = makeCanvas(720, 450, fake.gl);
    const renderer = createWebglRenderer(canvas)!;

    renderer.draw(makeFrame(90_000));
    expect(fake.draws.filter((d) => d.pass === "bake")).toHaveLength(1);

    // Resize backing store and viewport.
    canvas.width = 512;
    canvas.height = 384;
    renderer.draw(makeFrame(91_000, { viewport: { width: 1024, height: 768 } }));
    expect(fake.draws.filter((d) => d.pass === "bake")).toHaveLength(2);
    expect(fake.textureAllocations.at(-1)).toEqual({ width: 512, height: 384 });

    // Context restore rebuilds resources and re-bakes on the next draw.
    expect(renderer.restore()).toBe(true);
    renderer.draw(makeFrame(92_000, { viewport: { width: 1024, height: 768 } }));
    expect(fake.draws.filter((d) => d.pass === "bake")).toHaveLength(3);

    renderer.dispose();
  });
});

describe("WebGL renderer light pass", () => {
  it("lights the gutters no brighter with Green rig's green battens than with Red room's red ones", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    const battenLuminance = (epochMs: number) => {
      renderer.draw(makeFrame(epochMs));
      const [r, g, b] = fake.uniforms.get("uBars")!;
      return relativeLuminance({ r: r!, g: g!, b: b! });
    };
    const redRoomHold = 90_000;
    const greenRigHold = 3 * 180_000 + 90_000;

    expect(battenLuminance(greenRigHold)).toBeGreaterThan(0);
    expect(battenLuminance(greenRigHold)).toBeLessThanOrEqual(battenLuminance(redRoomHold) * 1.03);
    renderer.dispose();
  });

  it("lights the strips no harder with Green rig's green than with Red room's red", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    const frontStripLuminance = (epochMs: number) => {
      renderer.draw(makeFrame(epochMs));
      const [r, g, b] = fake.uniforms.get("uRowStrip")!;
      return relativeLuminance({ r: r!, g: g!, b: b! });
    };
    const redRoomHold = 90_000;
    const greenRigHold = 3 * 180_000 + 90_000;

    expect(frontStripLuminance(greenRigHold)).toBeGreaterThan(0);
    expect(frontStripLuminance(greenRigHold)).toBeLessThanOrEqual(
      frontStripLuminance(redRoomHold) * 1.03,
    );
    renderer.dispose();
  });

  it("takes each strip dark with its row while the change rolls down the truss", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    // 90.2 bars into Red room's window: the front row is dark, the back row has not begun to fade.
    renderer.draw(makeFrame(90.2 * 1875));
    const strips = fake.uniforms.get("uRowStrip")!;
    const rowStrip = (row: number) => strips.slice(row * 3, row * 3 + 3);

    expect(rowStrip(0)).toEqual([0, 0, 0]);
    expect(Math.max(...rowStrip(5))).toBeGreaterThan(0);
    renderer.dispose();
  });

  it("lights every row's strip, held still, under reduce motion", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    const stripsAt = (epochMs: number) => {
      renderer.draw(makeFrame(epochMs, { state: rigStateAt(epochMs, "still") }));
      return fake.uniforms.get("uRowStrip")!;
    };
    const held = stripsAt(90_000);

    for (let row = 0; row < 6; row += 1) {
      expect(Math.max(...held.slice(row * 3, row * 3 + 3)), `row ${row} strip`).toBeGreaterThan(0);
    }
    expect(stripsAt(120_000)).toEqual(held);
    renderer.dispose();
  });

  it("turns every strip off under house lights", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    renderer.draw(makeFrame(90_000, { state: rigStateAt(90_000, "house") }));

    expect(fake.uniforms.get("uRowStrip")!.every((value) => value === 0)).toBe(true);
    renderer.dispose();
  });
});

/** A head's beam intensity, from the second vec4 of its direction uniform. */
function headLevels(uniforms: Map<string, number[]>, count: number) {
  const dirs = uniforms.get("uHeadDir")!;
  return Array.from({ length: count }, (_, i) => dirs[i * 4 + 3]!);
}

/** A lens's light as drawn: each lens's linear color, three floats apiece. */
function lensColors(uniforms: Map<string, number[]>, count: number) {
  const colors = uniforms.get("uLensColor")!;
  return Array.from({ length: count }, (_, i) => colors.slice(i * 3, i * 3 + 3));
}

const luminanceOfRgb = ([r, g, b]: number[]) => relativeLuminance({ r: r!, g: g!, b: b! });

const redRoomHold = 90_000;
const coldHold = 5 * 180_000 + 90_000;
const cyanCutHold = 180_000 + 90_000;

describe("WebGL renderer hero heads", () => {
  it("draws 16 lit hero heads at 1440×900 and 8 at 375×812", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;

    renderer.draw(makeFrame(redRoomHold));
    expect(fake.uniforms.get("uHeadCount")).toEqual([16]);
    expect(headLevels(fake.uniforms, 16).every((level) => level > 0.5)).toBe(true);

    renderer.draw(makeFrame(redRoomHold, phoneFrame));
    expect(fake.uniforms.get("uHeadCount")).toEqual([8]);
    expect(headLevels(fake.uniforms, 8).every((level) => level > 0.5)).toBe(true);
    renderer.dispose();
  });

  it("hangs each head where the room puts it, throwing down the page", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    renderer.draw(makeFrame(redRoomHold));
    const pos = fake.uniforms.get("uHeadPos")!;
    const dir = fake.uniforms.get("uHeadDir")!;

    for (let i = 0; i < 16; i += 1) {
      expect(pos[i * 4]!, `head ${i} x`).toBeGreaterThan(0);
      expect(pos[i * 4]!, `head ${i} x`).toBeLessThan(1440);
      expect(pos[i * 4 + 3], `head ${i} row`).toBe(Math.floor(i / 8));
      // Beams throw downward (+y on screen) and are unit direction vectors.
      expect(dir[i * 4 + 1]!, `head ${i} throws down`).toBeGreaterThan(0.9);
      expect(Math.hypot(dir[i * 4]!, dir[i * 4 + 1]!)).toBeCloseTo(1, 5);
    }
    // The front row fans outward: its leftmost head points left, its rightmost right.
    expect(dir[0]!).toBeLessThan(0);
    expect(dir[7 * 4]!).toBeGreaterThan(0);
    renderer.dispose();
  });

  it("takes row 0's heads dark with row 0 during the roll while row 1's stay lit", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    // 90 bars into Red room's window: row 0 is dark, row 1 is still fading down.
    renderer.draw(makeFrame(90 * 1875));
    const levels = headLevels(fake.uniforms, 16);

    expect(levels.slice(0, 8).every((level) => level === 0)).toBe(true);
    expect(levels.slice(8).every((level) => level > 0)).toBe(true);
    renderer.dispose();
  });

  it("turns every head off under house lights", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    renderer.draw(makeFrame(redRoomHold, { state: rigStateAt(redRoomHold, "house") }));

    expect(headLevels(fake.uniforms, 16).every((level) => level === 0)).toBe(true);
    renderer.dispose();
  });

  it("holds every head lit and unchanged between two times in one look under reduce motion", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    const snapshot = (epochMs: number) => {
      renderer.draw(makeFrame(epochMs, { state: rigStateAt(epochMs, "still") }));
      return {
        pos: fake.uniforms.get("uHeadPos")!.slice(),
        dir: fake.uniforms.get("uHeadDir")!.slice(),
      };
    };
    const held = snapshot(redRoomHold);

    expect(headLevels(fake.uniforms, 16).every((level) => level > 0.5)).toBe(true);
    expect(snapshot(redRoomHold + 61_000)).toEqual(held);
    renderer.dispose();
  });

  it("keeps each row's beam color within the wash peak, so Cyan cut's and Cold's bright beams burn no harder than red ones", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    const beamLuminance = (epochMs: number) => {
      renderer.draw(makeFrame(epochMs));
      return luminanceOfRgb(fake.uniforms.get("uRowBeam")!.slice(0, 3));
    };

    expect(beamLuminance(cyanCutHold)).toBeGreaterThan(0);
    expect(beamLuminance(cyanCutHold)).toBeLessThanOrEqual(0.3 + 1e-6);
    expect(beamLuminance(coldHold)).toBeLessThanOrEqual(0.3 + 1e-6);
    renderer.dispose();
  });
});

describe("WebGL renderer lenses", () => {
  it("draws 32 lit lenses at 1440×900 and 24 at 375×812", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;

    renderer.draw(makeFrame(redRoomHold));
    expect(fake.uniforms.get("uLensCount")).toEqual([32]);
    expect(lensColors(fake.uniforms, 32).every((color) => luminanceOfRgb(color) > 0)).toBe(true);

    renderer.draw(makeFrame(redRoomHold, phoneFrame));
    expect(fake.uniforms.get("uLensCount")).toEqual([24]);
    expect(lensColors(fake.uniforms, 24).every((color) => luminanceOfRgb(color) > 0)).toBe(true);
    renderer.dispose();
  });

  it("turns every lens off under house lights", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    renderer.draw(makeFrame(redRoomHold, { state: rigStateAt(redRoomHold, "house") }));

    expect(lensColors(fake.uniforms, 32).every((color) => color.every((v) => v === 0))).toBe(true);
    renderer.dispose();
  });

  it("holds every lens lit and unchanged between two times in one look under reduce motion", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    const lensesAt = (epochMs: number) => {
      renderer.draw(makeFrame(epochMs, { state: rigStateAt(epochMs, "still") }));
      return lensColors(fake.uniforms, 32);
    };
    const held = lensesAt(redRoomHold);

    expect(held.every((color) => luminanceOfRgb(color) > 0)).toBe(true);
    expect(lensesAt(redRoomHold + 61_000)).toEqual(held);
    renderer.dispose();
  });

  it("lights Cold's cold-white lenses no harder than Red room's red ones", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    const brightestLens = (epochMs: number) => {
      renderer.draw(makeFrame(epochMs, { state: rigStateAt(epochMs, "still") }));
      return Math.max(...lensColors(fake.uniforms, 32).map(luminanceOfRgb));
    };

    expect(brightestLens(coldHold)).toBeGreaterThan(0);
    expect(brightestLens(coldHold)).toBeLessThanOrEqual(brightestLens(redRoomHold) * 1.03);
    renderer.dispose();
  });

  it("takes each row's lenses dark with their row while the change rolls down the truss", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    // 90.9 bars into Red room's window: row 2 is all but dark, and the back row has only begun to fade.
    renderer.draw(makeFrame(90.9 * 1875));
    const lenses = lensColors(fake.uniforms, 32).map(luminanceOfRgb);
    const rowTwo = lenses.slice(0, 8);
    const rowFive = lenses.slice(24);

    expect(Math.max(...rowTwo)).toBeLessThan(0.05 * Math.min(...rowFive));
    renderer.dispose();
  });
});

describe("WebGL renderer haze", () => {
  it("drifts the near and far layers at different rates", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    const phases = (epochMs: number) => {
      renderer.draw(makeFrame(epochMs));
      return { near: fake.uniforms.get("uHazeNear")![0]!, far: fake.uniforms.get("uHazeFar")![0]! };
    };
    const start = phases(10_000);
    const later = phases(10_000 + 4 * 1875);

    const nearTravel = later.near - start.near;
    const farTravel = later.far - start.far;
    expect(nearTravel).toBeGreaterThan(0);
    expect(farTravel).toBeGreaterThan(0);
    expect(nearTravel / farTravel).toBeCloseTo(2, 5);
    renderer.dispose();
  });

  it("holds the haze still under reduce motion", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    const phases = (epochMs: number) => {
      renderer.draw(makeFrame(epochMs, { state: rigStateAt(epochMs, "still") }));
      return [fake.uniforms.get("uHazeNear")![0], fake.uniforms.get("uHazeFar")![0]];
    };

    expect(phases(10_000)).toEqual(phases(70_000));
    renderer.dispose();
  });
});
