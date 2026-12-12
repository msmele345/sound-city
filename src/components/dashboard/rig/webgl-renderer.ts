import { renderHeadroom, themeTokens, zoneCeilings } from "./ceilings";
import {
  clampToCeiling,
  oklchToLinearSrgb,
  relativeLuminance,
  softClampKnee,
  type LinearRgb,
} from "./color";
import type { Oklch } from "./looks";
import type { RigState } from "./program";
import type { RigZones } from "./zones";

/** Everything one frame of the rig depends on. */
export type RigFrame = {
  state: RigState;
  zones: RigZones;
  /** The arrival and house-lights fade, 0..1. */
  master: number;
  /** The layer's size in CSS px. */
  viewport: { width: number; height: number };
  /** Backing-store pixels per CSS px: half the device pixel ratio. */
  scale: number;
};

export type WebglRenderer = {
  draw(frame: RigFrame): void;
  /** Rebuild GL resources after a context restore. False if that failed. */
  restore(): boolean;
  dispose(): void;
};

/** Edge LED bars: one per 48px of gutter, at most four per side, none below `lg`. */
const barPitchPx = 48;
const maxBarsPerSide = 4;
const barsMinViewportWidth = 1024;

const vertexSource = `#version 300 es
void main() {
  // One full-screen triangle, no buffers.
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const fragmentSource = `#version 300 es
precision highp float;
precision highp int;

uniform vec2 uBacking;     // backing store, px
uniform vec2 uCss;         // layer size, CSS px
uniform vec2 uBody;        // body top, body height (CSS px)
uniform float uFlyBottom;  // fly space bottom, viewport coords
uniform float uStage;      // fly space bottom at scroll 0
uniform vec4 uColumn;      // content box: left top right bottom
uniform vec4 uWordmark;
uniform vec4 uStripe;
uniform vec3 uBg;          // linear sRGB
uniform vec3 uBgDeep;
uniform vec3 uCeil;        // floor, wordmark, stripe (relative luminance)
uniform vec3 uFrame;       // linear color x level x master
uniform vec3 uBars;
uniform vec3 uBeams;
uniform vec3 uHaze;
uniform vec3 uFloorHaze;   // calibrated floor tint in haze color x density x master
uniform vec3 uFloorBars;   // calibrated gutter spill in bar color x level x master
uniform vec2 uBarCount;    // bars on the left, on the right

const float HEADROOM = ${renderHeadroom.toFixed(3)};
const float KNEE = ${softClampKnee.toFixed(3)};
// Half-res texel bleed: light never starts closer than this to a dimmer zone.
const float INSET = 4.0;

float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float ramp(float d, float inset, float f) { return smoothstep(inset, inset + f, d); }

// Compress linear light smoothly toward a ceiling, matching softClampToCeiling in color.ts.
vec3 softClamp(vec3 c, float ceiling) {
  if (ceiling <= 0.0) return vec3(0.0);
  float y = lum(c);
  float knee = ceiling * KNEE;
  if (y <= knee) return c;
  float headroom = ceiling - knee;
  float target = headroom <= 0.0
    ? ceiling
    : min(ceiling, knee + (headroom * (y - knee)) / (y - knee + headroom));
  return c * (target / y);
}

// Blend between two luminance ceilings in log space so dark edges ease in
// perceptually instead of dropping off a cliff at the low end.
float mixCeil(float low, float high, float t) {
  return exp(mix(log(low), log(high), t));
}

// Smooth interior weight of a rect: 0 outside (and within inset of any edge),
// rounded at corners so brighter zones never stencil a rectangle into light.
float boxWeight(vec2 p, vec4 r, float inset, float feather) {
  float dx = min(p.x - r.x, r.z - p.x);
  float dy = min(p.y - r.y, r.w - p.y);
  return ramp(dx, inset, feather) * ramp(dy, inset, feather);
}

// Distance from p to the outside of a rect (0 inside).
float outsideDistance(vec2 p, vec4 r) {
  vec2 d = max(vec2(r.x - p.x, r.y - p.y), vec2(p.x - r.z, p.y - r.w));
  return length(max(d, vec2(0.0)));
}

// The body background, repainted because the canvas is opaque. It mixes in a
// cube-root (about OKLab) space, as the CSS gradient does.
vec3 background(vec2 p) {
  if (p.y < uBody.x - 0.5 || p.y > uBody.x + uBody.y + 0.5) return uBgDeep;
  float t = (p.y - uBody.x) / max(uBody.y, 1.0);
  float u = clamp((t - 0.6) / 0.4, 0.0, 1.0);
  vec3 c = mix(pow(uBg, vec3(1.0 / 3.0)), pow(uBgDeep, vec3(1.0 / 3.0)), u);
  return c * c * c;
}

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y);
}
float fbm(vec2 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += amp * valueNoise(p);
    p = p * 2.03 + vec2(17.1, 9.2);
    amp *= 0.5;
  }
  return sum;
}

// Four nested, edge-lit rectangles in perspective, receding toward a vanishing
// point above the stage.
float frameGlow(vec2 p) {
  float stage = max(uStage, 120.0);
  vec2 vanish = vec2(uCss.x * 0.5, -0.22 * stage);
  vec2 center = vec2(uCss.x * 0.5, 0.38 * stage);
  vec2 halfSize = vec2(min(uCss.x * 0.3, 400.0), 0.22 * stage);
  float sum = 0.0;
  for (int i = 0; i < 4; i++) {
    float z = 1.0 + 0.4 * float(i) + 0.09 * float(i * i);
    vec2 c = vanish + (center - vanish) / z;
    vec2 q = abs(p - c) - halfSize / z;
    float d = abs(length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0));
    float line = 0.95 / (1.0 + d * d / 2.25) + 0.35 * exp(-d / 11.0);
    sum += line * (1.0 - 0.18 * float(i));
  }
  return sum;
}

// A fan of seven soft cones from one fixture. sigma is the cone's half-width.
float beamFan(vec2 p, vec2 origin, float base, float sigma, float reach) {
  vec2 v = p - origin;
  float sum = 0.0;
  for (int i = 0; i < 7; i++) {
    float angle = base + (float(i) - 3.0) * 0.13;
    vec2 dir = vec2(sin(angle), cos(angle));
    float along = dot(v, dir);
    if (along <= 0.0) continue;
    float across = abs(v.x * dir.y - v.y * dir.x);
    float phi = across / (along + 28.0);
    float cone = exp(-(phi * phi) / (sigma * sigma));
    sum += cone * exp(-along / reach) * smoothstep(0.0, 36.0, along);
  }
  return sum;
}

float barProfile(float dx) {
  float a = abs(dx);
  return exp(-a * a / 7.0) + 0.22 * exp(-a / 7.5);
}

float barGlow(vec2 p) {
  float sum = 0.0;
  for (int i = 0; i < 4; i++) {
    // Keep the innermost bar 36px from the column so its halo feathers cleanly into the floor.
    float centre = 12.0 + 48.0 * float(i);
    if (float(i) < uBarCount.x) sum += barProfile(p.x - centre);
    if (float(i) < uBarCount.y) sum += barProfile(uCss.x - p.x - centre);
  }
  // Brightest at the top of the wall, falling off as it runs down.
  return sum * (0.18 + 0.82 * exp(-p.y / (0.5 * uCss.y)));
}

vec3 encode(vec3 c) {
  c = max(c, vec3(0.0));
  vec3 low = c * 12.92;
  vec3 high = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
  return mix(low, high, step(vec3(0.0031308), c));
}

out vec4 outColor;

void main() {
  vec2 p = vec2(gl_FragCoord.x, uBacking.y - gl_FragCoord.y) * (uCss / uBacking);
  vec3 bg = background(p);

  vec3 light = vec3(0.0);
  light += uFrame * frameGlow(p);
  light += uBars * barGlow(p);
  if (uBeams.r + uBeams.g + uBeams.b > 0.0 || uHaze.r + uHaze.g + uHaze.b > 0.0) {
    float stage = max(uStage, 120.0);
    float fixtureY = 0.16 * stage;
    float reach = min(max(stage * 1.35, 240.0), max(uCss.x * 0.58, 180.0));
    // Beams bloom through the fly space, then dissolve naturally into the room
    // haze before reaching the floor or wordmark edges.
    float drop = exp(-max(p.y - 0.42 * stage, 0.0) / (0.16 * stage));
    vec2 left = vec2(uCss.x * 0.4, fixtureY);
    vec2 right = vec2(uCss.x * 0.6, fixtureY);
    float tight = beamFan(p, left, 0.5, 0.04, reach) + beamFan(p, right, -0.5, 0.04, reach);
    float wide = beamFan(p, left, 0.5, 0.14, reach) + beamFan(p, right, -0.5, 0.14, reach);
    light += uBeams * tight * 1.15 * drop;
    // Haze shows only where a beam lights it.
    float haze = 0.3 + 1.4 * fbm(p / 170.0);
    light += uHaze * wide * haze * 0.38 * drop;
  }

  // Room haze spilling softly into the floor: strongest next to the fly space
  // and the lit gutters, fading toward the middle of the column and down the
  // page. Kept near the floor budget so crossing zone boundaries never steps.
  float dyFloor = max(p.y - uFlyBottom, 0.0);
  float dxEdge = max(min(p.x - uColumn.x, uColumn.z - p.x), 0.0);
  float colHalf = max(0.5 * (uColumn.z - uColumn.x), 1.0);
  float centerness = clamp(dxEdge / colHalf, 0.0, 1.0);
  float topSpill = exp(-dyFloor / mix(340.0, 150.0, centerness));
  float sideSpill = (uBarCount.x > 0.0 || uBarCount.y > 0.0)
    ? exp(-dxEdge / 160.0) * (0.28 + 0.72 * exp(-p.y / (0.65 * uCss.y)))
    : 0.0;
  float totalSpill = 1.0 - (1.0 - topSpill) * (1.0 - sideSpill);
  vec3 spillColor = (uFloorHaze * topSpill + uFloorBars * sideSpill) / max(topSpill + sideSpill, 1e-4);
  float roomNoise = 0.9 + 0.2 * fbm(p / 220.0);
  light += spillColor * totalSpill * 0.96 * roomNoise;

  // Blend smoothly between zone ceilings in log-luminance space. Each feather
  // runs inward from its zone's edge so the floor holds 0.0083 everywhere.
  float flyW = ramp(uFlyBottom - p.y, INSET, clamp(0.45 * max(uStage, 120.0), 92.0, 118.0));
  float gutter = min(uColumn.x, uCss.x - uColumn.z);
  float gutterW = ramp(outsideDistance(p, uColumn), INSET, 48.0) * smoothstep(24.0, 48.0, gutter);
  float openW = 1.0 - (1.0 - flyW) * (1.0 - gutterW);
  float wordmarkW = boxWeight(p, uWordmark, INSET, 96.0);
  float stripeHalf = 0.5 * (uStripe.w - uStripe.y);
  float stripeW = boxWeight(p, uStripe, 2.0, max(min(8.0, stripeHalf - 2.0), 1.0));

  float ceiling = mixCeil(uCeil.x, 1.0, openW);
  ceiling = max(ceiling, mixCeil(uCeil.x, uCeil.y, wordmarkW));
  ceiling = max(ceiling, mixCeil(uCeil.x, uCeil.z, stripeW));
  ceiling *= HEADROOM;

  // Soft-clamp the added light, never the concrete background, so hue holds
  // and the floor never goes darker than --color-bg.
  float lightCeiling = max(ceiling - lum(bg), 0.0);
  outColor = vec4(encode(bg + softClamp(light, lightCeiling)), 1.0);
}`;

const uniformNames = [
  "uBacking",
  "uCss",
  "uBody",
  "uFlyBottom",
  "uStage",
  "uColumn",
  "uWordmark",
  "uStripe",
  "uBg",
  "uBgDeep",
  "uCeil",
  "uFrame",
  "uBars",
  "uBeams",
  "uHaze",
  "uFloorHaze",
  "uFloorBars",
  "uBarCount",
] as const;

type UniformName = (typeof uniformNames)[number];

type Resources = {
  program: WebGLProgram;
  uniforms: Record<UniformName, WebGLUniformLocation | null>;
};

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
}

function build(gl: WebGL2RenderingContext): Resources | null {
  const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  const uniforms = Object.fromEntries(
    uniformNames.map((name) => [name, gl.getUniformLocation(program, name)]),
  ) as Resources["uniforms"];
  return { program, uniforms };
}

/** Light is never negative: clip an out-of-gamut color to the display's. */
function linear(color: Oklch): LinearRgb {
  const { r, g, b } = oklchToLinearSrgb(color);
  return { r: Math.max(r, 0), g: Math.max(g, 0), b: Math.max(b, 0) };
}

function scaled(color: Oklch, level: number, peak = Infinity): [number, number, number] {
  const { r, g, b } = clampToCeiling(linear(color), peak);
  return [r * level, g * level, b * level];
}

/**
 * Calibrate a look color to a fixed target luminance so dimmer hues (Cold's
 * deep blue) tint the floor as evenly as brighter ones (Red room's red).
 */
function normalized(color: Oklch, targetLuminance: number): [number, number, number] {
  if (targetLuminance <= 0) return [0, 0, 0];
  const rgb = linear(color);
  const lum = relativeLuminance(rgb);
  if (lum <= 1e-9) return [0, 0, 0];
  const scale = targetLuminance / lum;
  return [rgb.r * scale, rgb.g * scale, rgb.b * scale];
}

/**
 * Beams and haze are washes of light, so they share a luminance peak: cold
 * white beams read as bright as red ones instead of burning out the stage.
 */
const washPeak = 0.3;

const rectUniform = ({ left, top, right, bottom }: RigZones["column"]) =>
  [left, top, right, bottom] as const;

/** How many bars fit in a gutter of this width, none below `lg`. */
function barCount(viewportWidth: number, gutterWidth: number) {
  if (viewportWidth < barsMinViewportWidth) return 0;
  return Math.max(
    0,
    Math.min(maxBarsPerSide, Math.floor(gutterWidth / barPitchPx)),
  );
}

/**
 * The WebGL2 rig. The caller sizes the canvas (backing store = viewport x
 * scale); this draws one full-screen triangle into it. Null when WebGL2 or the
 * shaders are unavailable.
 */
export function createWebglRenderer(
  canvas: HTMLCanvasElement,
): WebglRenderer | null {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    premultipliedAlpha: false,
    powerPreference: "low-power",
  });
  if (!gl) return null;
  let resources = build(gl);
  if (!resources) {
    // Hand the context back now rather than when the canvas is collected.
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return null;
  }

  const bg = scaled(themeTokens.bg, 1);
  const bgDeep = scaled(themeTokens["bg-deep"], 1);
  const floorLightBudget = Math.max(
    0,
    zoneCeilings.floor * renderHeadroom -
      relativeLuminance({ r: bg[0], g: bg[1], b: bg[2] }),
  );

  return {
    draw({ state, zones, master, viewport }) {
      if (!resources) return;
      const { program, uniforms } = resources;
      const { column } = zones;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program);
      gl.uniform2f(uniforms.uBacking, canvas.width, canvas.height);
      gl.uniform2f(uniforms.uCss, viewport.width, viewport.height);
      gl.uniform2f(uniforms.uBody, zones.body.top, zones.body.height);
      gl.uniform1f(uniforms.uFlyBottom, zones.flyBottom);
      gl.uniform1f(uniforms.uStage, zones.stageBottom);
      gl.uniform4f(uniforms.uColumn, ...rectUniform(column));
      gl.uniform4f(uniforms.uWordmark, ...rectUniform(zones.wordmark));
      gl.uniform4f(uniforms.uStripe, ...rectUniform(zones.stripe));
      gl.uniform3f(uniforms.uBg, ...bg);
      gl.uniform3f(uniforms.uBgDeep, ...bgDeep);
      gl.uniform3f(
        uniforms.uCeil,
        zoneCeilings.floor,
        zoneCeilings.wordmark,
        zoneCeilings.stripe,
      );
      gl.uniform3f(
        uniforms.uFrame,
        ...scaled(state.colors.frame, state.frame.intensity * master),
      );
      gl.uniform3f(
        uniforms.uBars,
        ...scaled(state.colors.bars, state.bars.intensity * master),
      );
      gl.uniform3f(
        uniforms.uBeams,
        ...scaled(state.colors.beams, state.beams.intensity * master, washPeak),
      );
      gl.uniform3f(
        uniforms.uHaze,
        ...scaled(state.colors.haze, state.haze.density * master, washPeak),
      );
      gl.uniform3f(
        uniforms.uFloorHaze,
        ...normalized(state.colors.haze, floorLightBudget * state.haze.density * master),
      );
      gl.uniform3f(
        uniforms.uFloorBars,
        ...normalized(state.colors.bars, floorLightBudget * state.bars.intensity * master),
      );
      gl.uniform2f(
        uniforms.uBarCount,
        barCount(viewport.width, column.left),
        barCount(viewport.width, viewport.width - column.right),
      );
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },

    restore() {
      resources = build(gl);
      return resources !== null;
    },

    dispose() {
      if (resources) gl.deleteProgram(resources.program);
      resources = null;
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
