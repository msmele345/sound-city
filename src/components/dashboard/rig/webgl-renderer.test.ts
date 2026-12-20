import { floorLightBudget } from "./ceilings";
import { nonNegativeLinear, relativeLuminance } from "./color";
import { rigStateAt } from "./program";
import { aimedPan, computeRoom, restingTiltDeg } from "./room";
import { standardLayouts } from "./room-fixtures";
import { createWebglRenderer, type RigFrame } from "./webgl-renderer";
import type { RigZones } from "./zones";

type FakeAllocation = {
  width: number;
  height: number;
  internalFormat: number;
  type: number;
};

type FakeDraw = {
  pass: "bake" | "haze" | "light";
  program: object | null;
  fbo: object | null;
  viewport: { x: number; y: number; width: number; height: number };
  textures: Map<number, object | null>;
  uniforms: Map<string, number[]>;
};

function createFakeGl(options: { floatColor?: boolean } = {}) {
  let boundFbo: object | null = null;
  let activeProgram: { sources: string[] } | null = null;
  let activeTextureUnit = 0;
  let boundTexture: object | null = null;
  const draws: FakeDraw[] = [];
  const textureAllocations: { width: number; height: number }[] = [];
  const allocations = new Map<object, FakeAllocation[]>();
  const fboTextures = new Map<object, object>();
  const bindings = new Map<number, object | null>();
  const viewport = { x: 0, y: 0, width: 0, height: 0 };
  const uniforms = new Map<string, number[]>();
  const shaderSources = new Map<object, string>();
  const deleted = { programs: 0, framebuffers: 0, textures: 0 };
  const floatColor = options.floatColor ?? true;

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
    TEXTURE1: 0x84c1,
    TEXTURE_MIN_FILTER: 0x2801,
    TEXTURE_MAG_FILTER: 0x2800,
    TEXTURE_WRAP_S: 0x2802,
    TEXTURE_WRAP_T: 0x2803,
    LINEAR: 0x2601,
    CLAMP_TO_EDGE: 0x812f,
    RGBA: 0x1908,
    RGBA8: 0x8058,
    RGBA16F: 0x881a,
    UNSIGNED_BYTE: 0x1401,
    HALF_FLOAT: 0x140b,
    BLEND: 0x0be2,

    createShader: () => ({}),
    shaderSource: (shader: object, source: string) => {
      shaderSources.set(shader, source);
    },
    compileShader: () => {},
    getShaderParameter: () => true,
    deleteShader: () => {},

    createProgram: () => ({ sources: [] as string[] }),
    attachShader: (program: { sources: string[] }, shader: object) => {
      program.sources.push(shaderSources.get(shader) ?? "");
    },
    linkProgram: () => {},
    getProgramParameter: () => true,
    deleteProgram: () => {
      deleted.programs += 1;
    },
    useProgram: (program: { sources: string[] } | null) => {
      activeProgram = program;
    },
    getUniformLocation: (_program: object, name: string) => ({ name }),

    createTexture: () => ({}),
    bindTexture: (_target: number, texture: object | null) => {
      boundTexture = texture;
      bindings.set(activeTextureUnit, texture);
    },
    texParameteri: () => {},
    texImage2D: (
      _target: number,
      _level: number,
      internalFormat: number,
      width: number,
      height: number,
      _border: number,
      _format: number,
      type: number,
    ) => {
      textureAllocations.push({ width, height });
      if (boundTexture) {
        const list = allocations.get(boundTexture) ?? [];
        list.push({ width, height, internalFormat, type });
        allocations.set(boundTexture, list);
      }
    },
    deleteTexture: () => {
      deleted.textures += 1;
    },
    activeTexture: (unit: number) => {
      activeTextureUnit = unit - gl.TEXTURE0;
    },

    createFramebuffer: () => ({}),
    bindFramebuffer: (_target: number, fbo: object | null) => {
      boundFbo = fbo;
    },
    framebufferTexture2D: (
      _target: number,
      _attachment: number,
      _textureTarget: number,
      texture: object | null,
    ) => {
      if (boundFbo && texture) fboTextures.set(boundFbo, texture);
    },
    deleteFramebuffer: () => {
      deleted.framebuffers += 1;
    },

    disable: () => {},
    viewport: (x: number, y: number, width: number, height: number) => {
      viewport.x = x;
      viewport.y = y;
      viewport.width = width;
      viewport.height = height;
    },
    uniform1i: (location: { name: string }, value: number) => {
      uniforms.set(location.name, [value]);
    },
    uniform1f: (location: { name: string }, value: number) => {
      uniforms.set(location.name, [value]);
    },
    uniform2f: (location: { name: string }, x: number, y: number) => {
      uniforms.set(location.name, [x, y]);
    },
    uniform2fv: (location: { name: string }, value: ArrayLike<number>) => {
      uniforms.set(location.name, Array.from(value));
    },
    uniform3f: (location: { name: string }, ...value: number[]) => {
      uniforms.set(location.name, value);
    },
    uniform3fv: (location: { name: string }, value: ArrayLike<number>) => {
      uniforms.set(location.name, Array.from(value));
    },
    uniform4f: (location: { name: string }, ...value: number[]) => {
      uniforms.set(location.name, value);
    },
    uniform4fv: (location: { name: string }, value: ArrayLike<number>) => {
      uniforms.set(location.name, Array.from(value));
    },
    uniform1fv: (location: { name: string }, value: ArrayLike<number>) => {
      uniforms.set(location.name, Array.from(value));
    },

    drawArrays: () => {
      const source = activeProgram?.sources.join("\n") ?? "";
      const pass = source.includes("out vec4 outMask")
        ? "bake"
        : source.includes("uniform sampler2D uMask")
          ? "light"
          : "haze";
      draws.push({
        pass,
        program: activeProgram,
        fbo: boundFbo,
        viewport: { ...viewport },
        textures: new Map(bindings),
        uniforms: new Map(uniforms),
      });
    },
    getExtension: (name: string) => {
      if (name === "WEBGL_lose_context") return { loseContext: () => {} };
      if (
        floatColor &&
        (name === "EXT_color_buffer_float" || name === "EXT_color_buffer_half_float")
      ) {
        return {};
      }
      return null;
    },
  };

  return {
    gl,
    draws,
    textureAllocations,
    allocations: (texture: object) => allocations.get(texture) ?? [],
    fboTextures,
    deleted,
    uniforms,
  };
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

/** The 1024×768 layout, beside the 1440×900 one in `makeFrame`'s defaults. */
const laptopFrame = {
  zones: {
    column: { left: 48, top: 32, right: 976, bottom: 2200 },
    flyBottom: 355,
    stageBottom: 355,
    wordmark: { left: 48, top: 383, right: 540, bottom: 485 },
    stripe: { left: 48, top: 509, right: 976, bottom: 517 },
    body: { top: 0, height: 2200 },
  } satisfies RigZones,
  viewport: { width: 1024, height: 768 },
};

describe("WebGL renderer bake pass", () => {
  it("bakes the room mask once on mount, then reuses it across animation and scroll frames", () => {
    const fake = createFakeGl();
    const canvas = makeCanvas(720, 450, fake.gl);
    const renderer = createWebglRenderer(canvas)!;
    expect(renderer).not.toBeNull();

    renderer.draw(makeFrame(90_000));
    expect(fake.draws.map((d) => d.pass)).toEqual(["bake", "haze", "light"]);
    expect(fake.textureAllocations).toEqual([
      { width: 720, height: 450 },
      { width: 180, height: 113 },
    ]);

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
      "haze",
      "light",
      "haze",
      "light",
      "haze",
      "light",
      "haze",
      "light",
    ]);
    expect(fake.textureAllocations).toHaveLength(2);
    renderer.dispose();
    expect(fake.deleted.framebuffers).toBeGreaterThanOrEqual(2);
    expect(fake.deleted.textures).toBeGreaterThanOrEqual(2);
    expect(fake.deleted.programs).toBeGreaterThanOrEqual(3);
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
    expect(fake.textureAllocations.slice(-2)).toEqual([
      { width: 512, height: 384 },
      { width: 128, height: 96 },
    ]);

    // Context restore rebuilds resources and re-bakes on the next draw.
    expect(renderer.restore()).toBe(true);
    renderer.draw(makeFrame(92_000, { viewport: { width: 1024, height: 768 } }));
    expect(fake.draws.filter((d) => d.pass === "bake")).toHaveLength(3);

    renderer.dispose();
  });
});

describe("WebGL renderer haze pass", () => {
  it("draws the haze at quarter resolution in its own pass and upsamples it into the full frame", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    renderer.draw(makeFrame(90_000));

    expect(fake.draws.map((d) => d.pass)).toEqual(["bake", "haze", "light"]);
    const haze = fake.draws[1]!;
    const light = fake.draws[2]!;
    const hazeTexture = fake.fboTextures.get(haze.fbo!);

    expect(hazeTexture).toBeDefined();
    expect(fake.allocations(hazeTexture!)).toEqual([
      {
        width: 180,
        height: 113,
        internalFormat: fake.gl.RGBA16F,
        type: fake.gl.HALF_FLOAT,
      },
    ]);
    expect(haze.viewport).toEqual({ x: 0, y: 0, width: 180, height: 113 });
    expect(haze.uniforms.get("uBacking")).toEqual([180, 113]);

    expect(light.fbo).toBeNull();
    expect(light.viewport).toEqual({ x: 0, y: 0, width: 720, height: 450 });
    expect(light.uniforms.get("uBacking")).toEqual([720, 450]);
    expect(light.textures.get(1)).toBe(hazeTexture);
    expect(light.uniforms.get("uHazeMap")).toEqual([1]);

    // Reuses the quarter-size target across frames.
    renderer.draw(makeFrame(90_500));
    expect(fake.draws.map((d) => d.pass)).toEqual([
      "bake",
      "haze",
      "light",
      "haze",
      "light",
    ]);
    expect(fake.allocations(hazeTexture!)).toHaveLength(1);
    renderer.dispose();
  });

  it("reallocates the quarter-res haze target when the backing store resizes", () => {
    const fake = createFakeGl();
    const canvas = makeCanvas(720, 450, fake.gl);
    const renderer = createWebglRenderer(canvas)!;
    renderer.draw(makeFrame(90_000));

    canvas.width = 512;
    canvas.height = 384;
    renderer.draw(makeFrame(90_000, { viewport: { width: 1024, height: 768 } }));

    const haze = fake.draws.filter((d) => d.pass === "haze").at(-1)!;
    expect(haze.viewport).toEqual({ x: 0, y: 0, width: 128, height: 96 });
    renderer.dispose();
  });

  it("falls back to a byte target when the GPU cannot render to half float", () => {
    const fake = createFakeGl({ floatColor: false });
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    renderer.draw(makeFrame(90_000));

    const haze = fake.draws.find((d) => d.pass === "haze")!;
    const hazeTexture = fake.fboTextures.get(haze.fbo!)!;
    expect(fake.allocations(hazeTexture)).toEqual([
      {
        width: 180,
        height: 113,
        internalFormat: fake.gl.RGBA8,
        type: fake.gl.UNSIGNED_BYTE,
      },
    ]);
    renderer.dispose();
  });
});

describe("WebGL renderer light pass", () => {
  it("lights the battens and the gutters no harder with Green rig's green battens than with Red room's red ones", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    const lit = (epochMs: number) => {
      renderer.draw(makeFrame(epochMs, { state: rigStateAt(epochMs, "still") }));
      return {
        brightestBatten: Math.max(...battenColors(fake.uniforms, 12).map(luminanceOfRgb)),
        gutterSpill: luminanceOfRgb(fake.uniforms.get("uFloorBattens")!),
      };
    };
    const redRoomHold = 90_000;
    const greenRigHold = 3 * 180_000 + 90_000;
    const red = lit(redRoomHold);
    const green = lit(greenRigHold);

    expect(green.brightestBatten).toBeGreaterThan(0);
    expect(green.brightestBatten).toBeLessThanOrEqual(red.brightestBatten * 1.03);
    expect(green.gutterSpill).toBeGreaterThan(0);
    expect(green.gutterSpill).toBeLessThanOrEqual(red.gutterSpill * 1.03);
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

/** A batten's light as drawn: each batten's linear color, three floats apiece. */
function battenColors(uniforms: Map<string, number[]>, count: number) {
  const colors = uniforms.get("uBattenColor")!;
  return Array.from({ length: count }, (_, i) => colors.slice(i * 3, i * 3 + 3));
}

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
/** Bar 72 of Red room's window: the converge peak. */
const redRoomConverge = 72 * 1875;
const coldHold = 5 * 180_000 + 90_000;
const cyanCutHold = 180_000 + 90_000;

describe("WebGL renderer hero heads", () => {
  it("draws 16 lit hero heads at 1440×900 and 8 at 375×812 once the phrase has built", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;

    renderer.draw(makeFrame(redRoomConverge));
    expect(fake.uniforms.get("uHeadCount")).toEqual([16]);
    expect(headLevels(fake.uniforms, 16).every((level) => level > 0.5)).toBe(true);

    renderer.draw(makeFrame(redRoomConverge, phoneFrame));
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
    renderer.dispose();
  });

  /** Each drawn head's beam direction points at `target`. */
  const expectAimedAt = (
    fake: ReturnType<typeof createFakeGl>,
    count: number,
    target: { x: number; y: number },
    label: string,
  ) => {
    const pos = fake.uniforms.get("uHeadPos")!;
    const dir = fake.uniforms.get("uHeadDir")!;
    for (let i = 0; i < count; i += 1) {
      const toTarget = { x: target.x - pos[i * 4]!, y: target.y - pos[i * 4 + 1]! };
      const length = Math.hypot(toTarget.x, toTarget.y);
      expect(dir[i * 4]!, `${label} head ${i} x`).toBeCloseTo(toTarget.x / length, 5);
      expect(dir[i * 4 + 1]!, `${label} head ${i} y`).toBeCloseTo(toTarget.y / length, 5);
    }
  };

  it("aims every head at the converge point at the converge peak, at each standard width", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    for (const { label, viewport, zones } of standardLayouts) {
      const room = computeRoom(viewport, zones);
      renderer.draw(makeFrame(redRoomConverge, { viewport, zones }));
      expectAimedAt(fake, room.heads.length, room.convergePoint, label);
    }
    renderer.dispose();
  });

  it("holds every head on the converge point under reduce motion, at each standard width (8 heads on phones)", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    for (const { label, viewport, zones } of standardLayouts) {
      const room = computeRoom(viewport, zones);
      expect(room.heads).toHaveLength(label === "375x812" ? 8 : 16);
      renderer.draw(makeFrame(redRoomHold, { viewport, zones, state: rigStateAt(redRoomHold, "still") }));
      expect(fake.uniforms.get("uHeadCount"), label).toEqual([room.heads.length]);
      expectAimedAt(fake, room.heads.length, room.convergePoint, label);
    }
    renderer.dispose();
  });

  it("points the heads along the program's own pan when nothing is converging and they rest at their row's tilt", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    // Bar 40 of Red room: a fan, no converge weight. The fan sways a few degrees around rest, so rest the heads there.
    const epochMs = 40 * 1875;
    const shown = rigStateAt(epochMs, "show");
    const state = {
      ...shown,
      heads: shown.heads.map((head, i) => ({ ...head, tilt: restingTiltDeg[Math.floor(i / 8)]! })),
    };
    renderer.draw(makeFrame(epochMs, { state }));
    const dir = fake.uniforms.get("uHeadDir")!;
    state.heads.forEach((head, i) => {
      expect(head.converge).toBe(0);
      expect(dir[i * 4]!, `head ${i}`).toBeCloseTo(Math.sin((head.pan * Math.PI) / 180), 5);
    });
    renderer.dispose();
  });

  it("swings the heads upstage in a tilt wave: each beam points where the room's aim says, and several lean toward the vanishing point", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    // Bar 10 of Violet haze's window: the tilt wave is mid-swell.
    const epochMs = 2 * 180_000 + 10 * 1875;
    const state = rigStateAt(epochMs, "show");
    expect(state.cue.current).toBe("tilt-wave");
    renderer.draw(makeFrame(epochMs, { state }));
    const room = computeRoom({ width: 1440, height: 900 }, baseZones);
    const dir = fake.uniforms.get("uHeadDir")!;
    const toVanish = (head: { x: number; y: number }) => Math.atan2(room.vanish.x - head.x, room.vanish.y - head.y);

    let closer = 0;
    room.heads.forEach((placed, i) => {
      const head = state.heads[placed.row * 8 + placed.index]!;
      const pan = (aimedPan(head, placed, room) * Math.PI) / 180;
      expect(dir[i * 4]!, `head ${i} x`).toBeCloseTo(Math.sin(pan), 5);
      expect(dir[i * 4 + 1]!, `head ${i} y`).toBeCloseTo(Math.cos(pan), 5);
      const drawn = Math.atan2(dir[i * 4]!, dir[i * 4 + 1]!);
      const programmed = (head.pan * Math.PI) / 180;
      if (Math.abs(drawn - toVanish(placed)) < Math.abs(programmed - toVanish(placed)) - 0.02) closer += 1;
    });
    expect(closer).toBeGreaterThanOrEqual(4);
    renderer.dispose();
  });

  it("lets more tilt shorten a beam: a head tilted to 30° thins out well before one pointing straight down", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    const state = rigStateAt(redRoomConverge, "show");
    const falloffAt = (tilt: number) => {
      renderer.draw(
        makeFrame(redRoomConverge, { state: { ...state, heads: state.heads.map((head) => ({ ...head, tilt })) } }),
      );
      return fake.uniforms.get("uHeadDir")![2]!;
    };

    expect(falloffAt(30)).toBeGreaterThan(1.5 * falloffAt(0));
    expect(falloffAt(0)).toBeGreaterThan(0);
    renderer.dispose();
  });

  it("takes row 0's heads dark with row 0 during the roll while row 1's stay lit", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    // 90 bars into Red room's window: row 0 is dark, row 1 is still fading down.
    renderer.draw(makeFrame(90 * 1875));
    const levels = headLevels(fake.uniforms, 16);

    expect(levels.slice(0, 8).every((level) => level === 0)).toBe(true);
    // The heads that have joined by now are still lit with their row; the extra ones have left already.
    for (const head of [8, 10, 13, 15]) expect(levels[head], `head ${head}`).toBeGreaterThan(0);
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

describe("WebGL renderer battens", () => {
  it("draws 12 lit battens at 1440×900 and 1024×768, and none at 375×812", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;

    for (const frame of [{}, laptopFrame]) {
      renderer.draw(makeFrame(redRoomHold, frame));
      expect(fake.uniforms.get("uBattenCount")).toEqual([12]);
      expect(battenColors(fake.uniforms, 12).every((color) => luminanceOfRgb(color) > 0)).toBe(true);
    }

    renderer.draw(makeFrame(redRoomHold, phoneFrame));
    expect(fake.uniforms.get("uBattenCount")).toEqual([0]);
    renderer.dispose();
  });

  it("hangs each batten where the room puts it, and says which ones hang in the gutters", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    renderer.draw(makeFrame(redRoomHold));
    const room = computeRoom({ width: 1440, height: 900 }, baseZones);
    const pos = fake.uniforms.get("uBattenPos")!;
    const info = fake.uniforms.get("uBattenInfo")!;

    expect(room.battens).toHaveLength(12);
    room.battens.forEach((batten, i) => {
      expect(pos.slice(i * 4, i * 4 + 4), `batten ${i}`).toEqual(
        [batten.x, batten.top, batten.bottom, batten.scale].map((v) => Math.fround(v)),
      );
      expect(info.slice(i * 2, i * 2 + 2), `batten ${i}`).toEqual([
        Math.fround(batten.depth),
        batten.inGutter ? 1 : 0,
      ]);
    });
    renderer.dispose();
  });

  it("lights each batten in its row's batten color, at its row's chase and row level", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    // 90.9 bars into Red room's window: the front row has already risen in Cyan cut's colors, the back row has only begun to fade in red.
    const frame = makeFrame(90.9 * 1875);
    renderer.draw(frame);
    const { rows } = frame.state;
    expect(rows[0]!.colors).not.toBe(rows[5]!.colors);
    expect(rows[0]!.batten * rows[0]!.level).toBeGreaterThan(0);
    expect(rows[5]!.batten * rows[5]!.level).toBeGreaterThan(0);

    const room = computeRoom(frame.viewport, frame.zones);
    const colors = battenColors(fake.uniforms, 12);
    const lightPerLevel = new Map<object, number[]>();
    room.battens.forEach((batten, i) => {
      const row = rows[batten.row]!;
      const rowLevel = row.batten * row.level;
      if (rowLevel < 1e-3) return;
      // The hue is the row's batten color.
      const wanted = nonNegativeLinear(row.colors.battens);
      const [r, g, b] = colors[i]!;
      const y = luminanceOfRgb(colors[i]!);
      const wantedY = relativeLuminance(wanted);
      expect(r! / y, `batten ${i} red`).toBeCloseTo(wanted.r / wantedY, 3);
      expect(g! / y, `batten ${i} green`).toBeCloseTo(wanted.g / wantedY, 3);
      expect(b! / y, `batten ${i} blue`).toBeCloseTo(wanted.b / wantedY, 3);
      lightPerLevel.set(row.colors, [...(lightPerLevel.get(row.colors) ?? []), y / rowLevel]);
    });
    // Within one look's colors, a batten is as bright as its chase level times its row level.
    expect(lightPerLevel.size).toBe(2);
    for (const values of lightPerLevel.values()) {
      for (const value of values) expect(value).toBeCloseTo(values[0]!, 6);
    }
    renderer.dispose();
  });

  it("takes each row's battens dark with their row while the change rolls down the truss", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    // 90.2 bars into Red room's window: the front row is dark, the back row has not begun to fade.
    renderer.draw(makeFrame(90.2 * 1875));
    const room = computeRoom({ width: 1440, height: 900 }, baseZones);
    const colors = battenColors(fake.uniforms, 12);
    const ofRow = (row: number) =>
      room.battens.flatMap((batten, i) => (batten.row === row ? [colors[i]!] : []));

    expect(ofRow(0).every((color) => color.every((v) => v === 0))).toBe(true);
    expect(ofRow(5).every((color) => luminanceOfRgb(color) > 0)).toBe(true);
    renderer.dispose();
  });

  it("turns every batten off under house lights", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    renderer.draw(makeFrame(redRoomHold, { state: rigStateAt(redRoomHold, "house") }));

    expect(battenColors(fake.uniforms, 12).every((color) => color.every((v) => v === 0))).toBe(true);
    expect(fake.uniforms.get("uFloorBattens")).toEqual([0, 0, 0]);
    renderer.dispose();
  });

  it("holds every batten lit and unchanged between two times in one look under reduce motion", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    const battensAt = (epochMs: number) => {
      renderer.draw(makeFrame(epochMs, { state: rigStateAt(epochMs, "still") }));
      return battenColors(fake.uniforms, 12);
    };
    const held = battensAt(redRoomHold);

    expect(held.every((color) => luminanceOfRgb(color) > 0)).toBe(true);
    expect(battensAt(redRoomHold + 61_000)).toEqual(held);
    renderer.dispose();
  });

  it("spills the gutter battens' light onto the floor only where a batten stands in a gutter", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;

    renderer.draw(makeFrame(redRoomHold, { state: rigStateAt(redRoomHold, "still") }));
    // Every gutter batten at full level: the spill is exactly the floor budget.
    expect(luminanceOfRgb(fake.uniforms.get("uFloorBattens")!)).toBeCloseTo(floorLightBudget, 6);
    expect(fake.uniforms.get("uGutterBattenCount")).toEqual([4]);

    renderer.draw(makeFrame(redRoomHold, phoneFrame));
    expect(fake.uniforms.get("uGutterBattenCount")).toEqual([0]);
    expect(fake.uniforms.get("uFloorBattens")).toEqual([0, 0, 0]);
    renderer.dispose();
  });
});

/** One look's window in the show, and one bar at 128 BPM, in ms. */
const lookWindowMs = 180_000;
const barMs = 1875;
const lookMidHold = (lookIndex: number) => lookIndex * lookWindowMs + lookWindowMs / 2;
const barOfLook = (lookIndex: number, bar: number) => lookIndex * lookWindowMs + bar * barMs;
/** The looks in show order: index n is the nth look's window. */
const lookNames = ["Red room", "Cyan cut", "Violet haze", "Green rig", "Acid split", "Cold"];

describe("WebGL renderer beam haze", () => {
  /** What the haze pass is given at an instant: the room haze and each hero row's beam glow, far and near. */
  function hazeGlow(epochMs: number, frameOverrides: Partial<RigFrame> = {}) {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    const frame = makeFrame(epochMs, frameOverrides);
    renderer.draw(frame);
    const haze = fake.draws.filter((d) => d.pass === "haze").at(-1)!;
    renderer.dispose();
    // Every hero row the room hangs heads on.
    const heroRows = new Set(computeRoom(frame.viewport, frame.zones).heads.map((head) => head.row));
    const rows = [...heroRows].map((row) => ({
      far: haze.uniforms.get("uRowBeamFar")!.slice(row * 3, row * 3 + 3),
      near: haze.uniforms.get("uRowBeamNear")!.slice(row * 3, row * 3 + 3),
      beams: nonNegativeLinear(frame.state.rows[row]!.colors.beams),
    }));
    return { rows, haze: haze.uniforms.get("uHaze")!.slice(), density: frame.state.haze.density };
  }

  const hue = ([r, g, b]: number[]) => {
    const total = r! + g! + b!;
    return total > 0 ? [r! / total, g! / total, b! / total] : [0, 0, 0];
  };
  const hueDistance = (a: number[], b: number[]) =>
    Math.max(...hue(a).map((v, i) => Math.abs(v - hue(b)[i]!)));

  it.each(lookNames.map((name, i) => [name, i] as const))(
    "lights each lit hero row's beam in its own hue, near the lamp and far along the throw, in %s",
    (name, lookIndex) => {
      const { rows } = hazeGlow(lookMidHold(lookIndex));

      rows.forEach(({ far, near, beams }, row) => {
        const own = [beams.r, beams.g, beams.b];
        expect(luminanceOfRgb(far)).toBeGreaterThan(0);
        expect(luminanceOfRgb(near)).toBeGreaterThan(0);
        expect(hueDistance(near, own)).toBeLessThan(0.01);
        // Green rig's white second row is the one beam with no hue of its own to keep far down the throw.
        if (name === "Green rig" && row === 1) return;
        expect(hueDistance(far, own)).toBeLessThan(0.01);
      });
    },
  );

  it("lights Violet haze's beams a different color from the haze", () => {
    const { rows, haze } = hazeGlow(lookMidHold(2));

    for (const { far, near } of rows) {
      expect(hueDistance(far, haze)).toBeGreaterThan(0.1);
      expect(hueDistance(near, haze)).toBeGreaterThan(0.1);
    }
  });

  const hazeInstants: [string, number][] = [
    ...lookNames.map((name, i): [string, number] => [`${name} mid-hold`, lookMidHold(i)]),
    ["Red room bar 8", barOfLook(0, 8)],
    ["Red room bar 44", barOfLook(0, 44)],
    ["Violet haze bar 8", barOfLook(2, 8)],
    ["Green rig bar 24", barOfLook(3, 24)],
  ];

  it.each(hazeInstants)(
    "gives the far glow no more light than the room haze it replaces, so gutters and floor gain nothing, at %s",
    (_label, epochMs) => {
      const { rows, haze } = hazeGlow(epochMs);
      const hazeLuminance = luminanceOfRgb(haze);

      for (const { far, near } of rows) {
        // Uniforms travel as float32, so allow its rounding.
        expect(luminanceOfRgb(far)).toBeLessThanOrEqual(hazeLuminance + 1e-6);
        // Where the beam is at least as bright as the haze, the far glow is exactly the haze's brightness.
        if (luminanceOfRgb(near) >= hazeLuminance) {
          expect(luminanceOfRgb(far)).toBeCloseTo(hazeLuminance, 6);
        }
      }
    },
  );

  it.each(lookNames.map((name, i) => [name, i] as const))(
    "gives the near glow the beam's own color at the wash peak, scaled by haze density, in %s",
    (_name, lookIndex) => {
      const { rows, density } = hazeGlow(lookMidHold(lookIndex));

      for (const { near } of rows) {
        expect(luminanceOfRgb(near)).toBeGreaterThan(0);
        expect(luminanceOfRgb(near)).toBeLessThanOrEqual(0.3 * density + 1e-6);
      }
    },
  );

  it.each([
    ["Red room", 0],
    ["Green rig", 3],
  ])("gives the near glow at least the far glow's light in %s, where beam and haze share one color", (_name, lookIndex) => {
    const { rows } = hazeGlow(lookMidHold(lookIndex));

    // The near-lamp boost itself is a shader gain on this glow, which the fake GL cannot see.
    for (const { far, near } of rows) {
      expect(luminanceOfRgb(near)).toBeGreaterThanOrEqual(luminanceOfRgb(far) - 1e-6);
    }
  });

  it("gives the haze no beam glow under house lights", () => {
    const { rows } = hazeGlow(redRoomHold, { state: rigStateAt(redRoomHold, "house") });

    for (const { far, near } of rows) {
      expect(far.every((v) => v === 0)).toBe(true);
      expect(near.every((v) => v === 0)).toBe(true);
    }
  });

  it("holds the beam glow unchanged between two times in one look under reduce motion", () => {
    const glowAt = (epochMs: number) => {
      const { rows } = hazeGlow(epochMs, { state: rigStateAt(epochMs, "still") });
      return rows.map(({ far, near }) => ({ far, near }));
    };
    const held = glowAt(redRoomHold);

    expect(luminanceOfRgb(held[0]!.near)).toBeGreaterThan(0);
    expect(glowAt(redRoomHold + 61_000)).toEqual(held);
  });
});

describe("WebGL renderer Green rig's white fan", () => {
  const greenRig = 3;
  /** A beam's chroma in rough terms: how far its brightest channel is above its dimmest, as a share of the brightest. */
  const spread = ([r, g, b]: number[]) => (Math.max(r!, g!, b!) - Math.min(r!, g!, b!)) / Math.max(r!, g!, b!);
  const rowBeam = (uniforms: Map<string, number[]>, row: number) =>
    uniforms.get("uRowBeam")!.slice(row * 3, row * 3 + 3);
  const isGreenLight = ([r, g, b]: number[]) => g! > 2 * r! && g! > 1.5 * b!;

  it.each([
    ["the converge peak", barOfLook(greenRig, 72)],
    ["mid-hold", lookMidHold(greenRig)],
  ])("hands the second row a cold-white beam and the front row a green one at %s", (_label, epochMs) => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    renderer.draw(makeFrame(epochMs));

    expect(isGreenLight(rowBeam(fake.uniforms, 0))).toBe(true);
    const white = rowBeam(fake.uniforms, 1);
    expect(luminanceOfRgb(white)).toBeGreaterThan(0);
    expect(spread(white)).toBeLessThan(0.2);
    // Both burn at the same wash peak: the white is no harder than the green.
    expect(luminanceOfRgb(white)).toBeCloseTo(luminanceOfRgb(rowBeam(fake.uniforms, 0)), 6);
    renderer.dispose();
  });

  it("gives the white row a lighter share of the wordmark's pool than the green front row, and every other look's rows an equal one", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    const poolShares = (epochMs: number) => {
      renderer.draw(makeFrame(epochMs));
      return fake.uniforms.get("uRowPool")!.slice(0, 2);
    };

    const [front, second] = poolShares(barOfLook(greenRig, 72));
    expect(front).toBe(1);
    expect(second).toBeGreaterThan(0.2);
    expect(second).toBeLessThan(front!);
    for (const [n, name] of lookNames.entries()) {
      if (n === greenRig) continue;
      const [a, b] = poolShares(barOfLook(n, 72));
      expect(b, name).toBe(a);
    }
    renderer.dispose();
  });

  it("gives the white row a haze-hued beam below the fly space at the beam's own luminance, and every other row, in every look, its own beam", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    const rows = (epochMs: number) => {
      renderer.draw(makeFrame(epochMs));
      const frame = makeFrame(epochMs);
      return [0, 1].map((row) => ({
        beam: rowBeam(fake.uniforms, row),
        below: fake.uniforms.get("uRowBeamBelow")!.slice(row * 3, row * 3 + 3),
        haze: nonNegativeLinear(frame.state.room.haze),
      }));
    };
    const share = (rgb: number[]) => rgb.map((v) => v / (rgb[0]! + rgb[1]! + rgb[2]!));

    const [front, second] = rows(barOfLook(greenRig, 72));
    expect(front!.below).toEqual(front!.beam);
    expect(isGreenLight(second!.below)).toBe(true);
    const hazeShare = share([second!.haze.r, second!.haze.g, second!.haze.b]);
    expect(Math.max(...share(second!.below).map((v, i) => Math.abs(v - hazeShare[i]!)))).toBeLessThan(0.01);
    expect(luminanceOfRgb(second!.below)).toBeCloseTo(luminanceOfRgb(second!.beam), 5);
    for (const [n, name] of lookNames.entries()) {
      if (n === greenRig) continue;
      for (const row of rows(barOfLook(n, 72))) expect(row.below, name).toEqual(row.beam);
    }
    renderer.dispose();
  });

  it("draws only the front row's 8 heads at 375×812, all green", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    renderer.draw(makeFrame(barOfLook(greenRig, 72), phoneFrame));

    expect(fake.uniforms.get("uHeadCount")).toEqual([8]);
    const pos = fake.uniforms.get("uHeadPos")!;
    for (let i = 0; i < 8; i += 1) {
      const row = pos[i * 4 + 3]!;
      expect(isGreenLight(rowBeam(fake.uniforms, row)), `head ${i} beam`).toBe(true);
    }
    renderer.dispose();
  });

  it("keeps the white row's far glow green-hued, near the room haze's hue and not grey, with the haze's own brightness", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
    renderer.draw(makeFrame(barOfLook(greenRig, 72)));
    const haze = fake.draws.filter((d) => d.pass === "haze").at(-1)!;
    const far = haze.uniforms.get("uRowBeamFar")!.slice(3, 6);
    const room = haze.uniforms.get("uHaze")!.slice();
    renderer.dispose();

    expect(isGreenLight(far)).toBe(true);
    expect(spread(far)).toBeGreaterThan(0.4);
    const share = (rgb: number[]) => rgb.map((v) => v / (rgb[0]! + rgb[1]! + rgb[2]!));
    expect(Math.max(...share(far).map((v, i) => Math.abs(v - share(room)[i]!)))).toBeLessThan(0.01);
    expect(luminanceOfRgb(far)).toBeLessThanOrEqual(luminanceOfRgb(room) + 1e-6);
  });
});

describe("WebGL renderer LED wall", () => {
  const luminanceRatio = (a: number[], b: number[]) => luminanceOfRgb(a) / luminanceOfRgb(b);

  it("draws four sections at 1440×900 and 1024×768, and none at 375×812", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;

    for (const frame of [{}, laptopFrame]) {
      renderer.draw(makeFrame(redRoomHold, frame));
      expect(fake.uniforms.get("uWallCount")).toEqual([4]);
    }
    renderer.draw(makeFrame(redRoomHold, phoneFrame));
    expect(fake.uniforms.get("uWallCount")).toEqual([0]);
    renderer.dispose();
  });

  it("hangs each section where the room puts it, in both passes, at row 1's scale and depth", () => {
    const fake = createFakeGl();
    const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;

    for (const frameOverrides of [{}, laptopFrame]) {
      const frame = makeFrame(redRoomHold, frameOverrides);
      renderer.draw(frame);
      const room = computeRoom(frame.viewport, frame.zones);
      const wanted = room.ledWall.flatMap((s) => [s.left, s.top, s.right, s.bottom].map((v) => Math.fround(v)));
      expect(room.ledWall).toHaveLength(4);
      for (const pass of ["haze", "light"]) {
        const draw = fake.draws.findLast((d) => d.pass === pass)!;
        expect(draw.uniforms.get("uWallCount"), pass).toEqual([4]);
        expect(draw.uniforms.get("uWallRects")!.slice(0, 16), pass).toEqual(wanted);
      }
      const info = fake.uniforms.get("uWallInfo")!;
      expect(info[0]).toBeCloseTo(room.ledWall[0]!.scale, 6);
      expect(info[1]).toBeCloseTo(room.ledWall[0]!.depth, 6);
    }
    renderer.dispose();
  });

  describe("edge", () => {
    const edgeAt = (fake: ReturnType<typeof createFakeGl>, renderer: NonNullable<ReturnType<typeof createWebglRenderer>>, frame: RigFrame) => {
      renderer.draw(frame);
      return { edge: fake.uniforms.get("uWallEdge")!, haze: fake.uniforms.get("uHaze")! };
    };

    it("catches the room's haze color at a low level, in every look", () => {
      const fake = createFakeGl();
      const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
      lookNames.forEach((name, n) => {
        const { edge, haze } = edgeAt(fake, renderer, makeFrame(lookMidHold(n)));
        const edgeY = luminanceOfRgb(edge);
        const hazeY = luminanceOfRgb(haze);
        expect(edgeY, name).toBeGreaterThan(0);
        // A faint line, well below the haze glow it sits in.
        expect(edgeY, name).toBeLessThan(0.6 * hazeY);
        // The haze's own hue.
        edge.forEach((v, c) => expect(v / edgeY, `${name} channel ${c}`).toBeCloseTo(haze[c]! / hazeY, 4));
      });
      renderer.dispose();
    });

    it("dims and returns with row 1 through the rolling dark change while row 0's strip stays lit", () => {
      const fake = createFakeGl();
      const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
      const at = (bars: number) => {
        const frame = makeFrame(barOfLook(0, bars));
        const { edge, haze } = edgeAt(fake, renderer, frame);
        return { level: frame.state.ledWall.level, edge, haze, strip0: fake.uniforms.get("uRowStrip")!.slice(0, 3) };
      };

      const lit = at(80);
      const halfway = at(89.5);
      // Row 1 is dark, row 0 is already rising again.
      const dark = at(90.75);
      const back = at(94);

      expect(lit.level).toBe(1);
      expect(halfway.level).toBeGreaterThan(0.3);
      expect(halfway.level).toBeLessThan(0.7);
      expect(dark.level).toBe(0);
      expect(dark.edge).toEqual([0, 0, 0]);
      expect(luminanceOfRgb(dark.strip0)).toBeGreaterThan(0);
      // The edge follows the level: per unit of haze, it is the same light at half level as at full, halved.
      const perHaze = (state: ReturnType<typeof at>) => luminanceRatio(state.edge, state.haze);
      expect(perHaze(halfway) / halfway.level).toBeCloseTo(perHaze(lit) / lit.level, 4);
      expect(back.level).toBe(1);
      expect(perHaze(back)).toBeCloseTo(perHaze(lit), 3);
      renderer.dispose();
    });

    it("has no haze color of its own under house lights, where the work light shows the edge and the faces stay dark", () => {
      const fake = createFakeGl();
      const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
      const house = rigStateAt(redRoomHold, "house");
      renderer.draw(makeFrame(redRoomHold, { state: house }));

      expect(fake.uniforms.get("uWallEdge")).toEqual([0, 0, 0]);
      expect(luminanceOfRgb(fake.uniforms.get("uStructure")!)).toBeGreaterThan(0);
      // The sections are still drawn, so their faces hide the structure behind them.
      expect(fake.uniforms.get("uWallCount")).toEqual([4]);
      renderer.dispose();
    });

    it("holds unchanged between two times in one look under reduce motion", () => {
      const fake = createFakeGl();
      const renderer = createWebglRenderer(makeCanvas(720, 450, fake.gl))!;
      const stillAt = (epochMs: number) =>
        edgeAt(fake, renderer, makeFrame(epochMs, { state: rigStateAt(epochMs, "still") })).edge;
      const held = stillAt(redRoomHold);

      expect(luminanceOfRgb(held)).toBeGreaterThan(0);
      expect(stillAt(redRoomHold + 61_000)).toEqual(held);
      renderer.dispose();
    });
  });
});
