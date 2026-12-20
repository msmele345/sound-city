import { floorLightBudget, renderHeadroom, themeTokens, zoneCeilings } from "./ceilings";
import {
  clampToCeiling,
  nonNegativeLinear,
  scaleToLuminance,
  softClampKnee,
  type LinearRgb,
} from "./color";
import type { FixtureColors, Oklch } from "./looks";
import type { RigState } from "./program";
import {
  aimedPan,
  computeRoom,
  flyFeather,
  headsPerRow,
  ledWallSections,
  maxRoomBattens,
  maxRoomHeads,
  maxRoomLenses,
  maxRoomRows,
  maxRoomSpines,
  zoneInsetPx,
  type RoomGeometry,
} from "./room";
import type { RigZones } from "./zones";

/** Everything one frame of the rig depends on. */
export type RigFrame = {
  state: RigState;
  zones: RigZones;
  /** The arrival and house-lights fade, 0..1. */
  master: number;
  /** The layer's size in CSS px. */
  viewport: { width: number; height: number };
  /** Backing-store pixels per CSS px: a fraction of the device pixel ratio. */
  scale: number;
};

export type WebglRenderer = {
  draw(frame: RigFrame): void;
  /** Rebuild GL resources after a context restore. False if that failed. */
  restore(): boolean;
  dispose(): void;
};

const maxRows = maxRoomRows;
const maxSpines = maxRoomSpines;
const maxHeads = maxRoomHeads;
const maxLenses = maxRoomLenses;
const maxBattens = maxRoomBattens;
/** The hero rows: the front two truss rows. */
const maxHeroRows = maxRoomHeads / headsPerRow;

/**
 * Beams and haze are washes of light, so they share a luminance peak: cold
 * white beams read as bright as red ones instead of burning out the stage.
 */
const washPeak = 0.3;

/**
 * White beams over color: a row whose beams are near-neutral (cold white's
 * OKLCH chroma is 0.02) while its lenses are colored (0.2 in Green rig), as in
 * Green rig's white fan. The rule reads only the row's own colors, which change
 * only while the row is dark, so it never flips on a lit row. Cold's white
 * beams don't count: its lenses are as white as its beams.
 */
const neutralChroma = 0.03;
const chromaticChroma = 0.08;
const isWhiteOverColor = (colors: FixtureColors) =>
  colors.beams.c <= neutralChroma && colors.lenses.c >= chromaticChroma;

/**
 * The share of the wordmark's pool a white fan's beams light, against 1 for
 * every other beam. The pool's edge into the floor sits at the 0.004 luminance
 * step limit at 1440x900 with green beams alone (0.00394), and the 8-bit output
 * jitters that step by about a green code (0.0009); with the white row added at
 * full share it measured 0.0041. At 0.4 it measures 0.0031.
 */
const whiteFanPoolShare = 0.4;

/**
 * Battens, strips and lenses share a luminance peak at red's, so Green rig's
 * green and Cold's cold white light no harder than Red room's red.
 */
const ledPeak = 0.19;

/**
 * A hero beam lights the haze around it in its own color, not the room's haze
 * color, so it reads as a shaft of light rather than another truss line. Along
 * the throw its glow runs from the near light, the beam's color at the wash peak
 * x `beamHazeNearGain`, to the far light, the beam's hue at the room haze's
 * luminance x `beamHazeFarGain` (1 is the level the haze took from beams
 * before). The near share falls by e every `beamHazeNearThrow` of the throw (1
 * is the head's whole throw to the bottom of the viewport), and only inside the
 * fly space, so the gutters and the floor keep their old luminance.
 */
const beamHazeNearGain = 6.0;
const beamHazeFarGain = 1.0;
const beamHazeNearThrow = 0.35;

/**
 * The LED wall's edge catches the room's haze color at this share of the haze,
 * as the truss's haze tint does (`uHaze * 0.5`): a faint line, not a frame.
 */
const wallEdgeGain = 0.5;

const vertexSource = `#version 300 es
void main() {
  // One full-screen triangle, no buffers.
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

/**
 * Bake pass: draws the room's static structure once into an RGBA8 mask texture
 * (r: truss intensity, g: strip intensity, b: truss depth, a: strip depth).
 * Nothing in this shader depends on time.
 */
const bakeFragmentSource = `#version 300 es
precision highp float;
precision highp int;

uniform vec2 uBacking;
uniform vec2 uCss;
uniform int uRowCount;
uniform vec4 uRows[${maxRows}];      // left, right, y, scale
uniform int uSpineCount;
uniform vec4 uSpines[${maxSpines}];  // start.x, start.y, end.x, end.y
uniform float uRowHalfChord[${maxRows}];
uniform int uStripCount;
uniform vec4 uStrips[${maxRows}];    // left, right, y, scale

out vec4 outMask;

float segmentDist(vec2 p, vec2 a, vec2 b, out float t) {
  vec2 ab = b - a;
  t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1.0), 0.0, 1.0);
  return length(p - (a + ab * t));
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uBacking.y - gl_FragCoord.y) * (uCss / uBacking);
  float px = max(uCss.x / max(uBacking.x, 1.0), 1.0);
  float rowDenom = max(float(uRowCount - 1), 1.0);

  float trussVal = 0.0;
  float trussDepth = 1.0;
  float bestWeight = 0.0;
  float backScale = 1.0;

  // Lateral truss rows: double-chord steel box trusses with diagonal bracing.
  for (int i = 0; i < ${maxRows}; i++) {
    if (i >= uRowCount) break;
    vec4 row = uRows[i];
    float left = row.x;
    float right = row.y;
    float ry = row.z;
    float sc = row.w;
    backScale = sc;
    float depth = float(i) / rowDenom;

    float halfChord = uRowHalfChord[i];
    float tUnused;
    float dTop = segmentDist(p, vec2(left, ry - halfChord), vec2(right, ry - halfChord), tUnused);
    float dBot = segmentDist(p, vec2(left, ry + halfChord), vec2(right, ry + halfChord), tUnused);
    float dMid = segmentDist(p, vec2(left, ry), vec2(right, ry), tUnused);

    float chordW = max(1.4 * sc, 0.8 * px);
    float chord = exp(-(dTop * dTop) / (chordW * chordW)) + exp(-(dBot * dBot) / (chordW * chordW));

    float pitch = max(26.0 * sc, 10.0);
    float localX = fract((p.x - left) / pitch);
    float localY = (p.y - ry) / max(halfChord, 1.0);
    float diagY = abs(localX * 2.0 - 1.0) * 2.0 - 1.0;
    float dDiag = abs(localY - diagY) * halfChord * 0.65;
    float inSpan = smoothstep(0.0, 2.0, p.x - left) * smoothstep(0.0, 2.0, right - p.x)
      * step(abs(p.y - ry), halfChord);
    float braceW = max(0.85 * sc, 0.55 * px);
    float brace = inSpan * smoothstep(2.0, 3.8, halfChord) * 0.44
      * exp(-(dDiag * dDiag) / (braceW * braceW));

    float halo = 0.16 * exp(-dMid / (7.0 * sc + 2.0));
    float val = clamp(chord * 0.9 + brace + halo, 0.0, 1.0);

    trussVal = max(trussVal, val);
    if (val > bestWeight) {
      bestWeight = val;
      trussDepth = depth;
    }
  }

  // Longitudinal spines running front to back and converging on the vanishing point.
  float backZSpan = max(1.0 / max(backScale, 0.05) - 1.0, 1e-4);
  for (int i = 0; i < ${maxSpines}; i++) {
    if (i >= uSpineCount) break;
    vec4 sp = uSpines[i];
    float t;
    float d = segmentDist(p, sp.xy, sp.zw, t);
    float sc = mix(1.0, backScale, t);
    float depth = clamp((1.0 / max(sc, 0.05) - 1.0) / backZSpan, 0.0, 1.0);
    float spineW = max(1.25 * sc, 0.72 * px);
    float val = clamp(
      0.74 * exp(-(d * d) / (spineW * spineW)) + 0.13 * exp(-d / (5.5 * sc + 1.5)),
      0.0,
      1.0
    );
    trussVal = max(trussVal, val);
    if (val > bestWeight) {
      bestWeight = val;
      trussDepth = depth;
    }
  }

  // LED strips along each truss row's lower chord: a bright thin core in a
  // soft halo, ending smoothly where the row does.
  float stripVal = 0.0;
  float stripDepth = 1.0;
  float stripBest = 0.0;
  for (int i = 0; i < ${maxRows}; i++) {
    if (i >= uStripCount) break;
    vec4 st = uStrips[i];
    float sc = st.w;
    float tUnused;
    float d = segmentDist(p, vec2(st.x, st.z), vec2(st.y, st.z), tUnused);
    float coreW = max(1.6 * sc, 0.9 * px);
    float core = exp(-(d * d) / (coreW * coreW));
    float glow = 0.36 * exp(-d / (4.0 * sc + 1.5));
    float ends = smoothstep(0.0, 6.0, p.x - st.x) * smoothstep(0.0, 6.0, st.y - p.x);
    float val = clamp((core * 0.95 + glow) * ends, 0.0, 1.0);
    stripVal = max(stripVal, val);
    if (val > stripBest) {
      stripBest = val;
      stripDepth = float(i) / rowDenom;
    }
  }

  outMask = vec4(
    clamp(trussVal, 0.0, 1.0),
    clamp(stripVal, 0.0, 1.0),
    clamp(trussDepth, 0.0, 1.0),
    clamp(stripDepth, 0.0, 1.0)
  );
}`;

/** A number as a GLSL float literal. */
const glslFloat = (value: number) => (Number.isInteger(value) ? value.toFixed(1) : String(value));

/** The fly space's ceiling feather as a GLSL expression, from the same numbers `room.ts` exports. */
const flyFeatherGlsl = `clamp(${glslFloat(flyFeather.share)} * stage, ${glslFloat(flyFeather.minPx)}, ${glslFloat(flyFeather.maxPx)})`;

/**
 * Shader helpers shared by the full-resolution light pass and the quarter-resolution
 * haze pass. Kept in one string so the renderer chunk carries one copy.
 */
const fragmentSharedSource = `precision highp float;
precision highp int;

// Half-res texel bleed: light never starts closer than this to a dimmer zone.
const float INSET = ${glslFloat(zoneInsetPx)};

float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float ramp(float d, float inset, float f) { return smoothstep(inset, inset + f, d); }

// Distance from p to the outside of a rect (0 inside).
float outsideDistance(vec2 p, vec4 r) {
  vec2 d = max(vec2(r.x - p.x, r.y - p.y), vec2(p.x - r.z, p.y - r.w));
  return length(max(d, vec2(0.0)));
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
// Fractal noise over a few octaves, scaled to the range four octaves span
// (0 to 0.9375), so fewer octaves change the grain and not the brightness.
float fbm(vec2 p, int octaves) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < octaves; i++) {
    sum += amp * valueNoise(p);
    p = p * 2.03 + vec2(17.1, 9.2);
    amp *= 0.5;
  }
  return sum * 0.9375 / (1.0 - 2.0 * amp);
}

uniform int uWallCount;    // LED wall sections drawn: 4 at lg and up, none below
uniform vec4 uWallRects[${ledWallSections}]; // left, top, right, bottom, CSS px

// The LED wall at p: x is the faces' coverage (1 inside a section, 0 outside,
// antialiased over one backing px), y the edge band's, a \`band\` wide strip
// just inside each outline.
vec2 wallCover(vec2 p, float px, float band) {
  vec2 cover = vec2(0.0);
  for (int i = 0; i < ${ledWallSections}; i++) {
    if (i >= uWallCount) break;
    vec4 r = uWallRects[i];
    float d = min(min(p.x - r.x, r.z - p.x), min(p.y - r.y, r.w - p.y));
    float face = clamp(d / px + 0.5, 0.0, 1.0);
    cover = max(cover, vec2(face, face * (1.0 - clamp((d - band) / px + 0.5, 0.0, 1.0))));
  }
  return cover;
}

const float CORE_SIGMA = 0.022;
// The share of a beam left behind the content column, where it is a floor tint.
const float BEAM_FLOOR_SHARE = 0.02;
const float SCATTER_SIGMA = 0.075;
// Past this angle the scatter is under exp(-9) of its peak, so the beam is skipped.
const float BEAM_CUTOFF = 3.0 * SCATTER_SIGMA;
const float BEAM_HAZE_NEAR_GAIN = ${glslFloat(beamHazeNearGain)};
const float BEAM_HAZE_FAR_GAIN = ${glslFloat(beamHazeFarGain)};
const float BEAM_HAZE_NEAR_THROW = ${glslFloat(beamHazeNearThrow)};

// A hero head's scatter cone lights the haze: strongest at the head, thinning
// and narrowing along the throw, and still holding a third of its strength at
// the bottom of the viewport.
float heroBeamScatter(vec2 p, vec4 pos, vec4 dir) {
  vec2 v = p - pos.xy;
  float along = dot(v, dir.xy);
  if (along <= 0.0) return 0.0;
  float cross = abs(v.x * dir.y - v.y * dir.x);
  float denom = along + 28.0;
  if (cross > BEAM_CUTOFF * denom) return 0.0;
  float phi2 = (cross * cross) / (denom * denom);
  float fall = along * dir.z;
  float scatterSigma = SCATTER_SIGMA * (1.0 - 0.3 * clamp(fall, 0.0, 1.0));
  float base = dir.w * smoothstep(0.0, 36.0, along);
  return base * exp(-phi2 / (scatterSigma * scatterSigma) - fall);
}

// 1 at the lamp, falling by e every BEAM_HAZE_NEAR_THROW of the throw.
float heroBeamNearness(vec2 p, vec4 pos, vec4 dir) {
  float fall = max(dot(p - pos.xy, dir.xy), 0.0) * dir.z;
  return exp(-fall / BEAM_HAZE_NEAR_THROW);
}

// One lens: a gaussian point in a soft halo (x, y) and a short soft cone
// hanging below it (z). All fall off within tens of px, scaled by depth.
vec3 lensShape(vec2 d, float sc) {
  float coreR = 2.4 * sc + 1.0;
  float haloR = 11.0 * sc + 3.5;
  float core = exp(-dot(d, d) / (coreR * coreR));
  float halo = exp(-dot(d, d) / (haloR * haloR));
  float coneLen = 34.0 * sc + 8.0;
  float coneW = (1.6 + 0.12 * max(d.y, 0.0)) * sc + 1.0;
  float cone = d.y > 0.0
    ? exp(-d.y / coneLen) * exp(-(d.x * d.x) / (coneW * coneW))
    : 0.0;
  return vec3(core, halo, cone);
}

// A batten's horizontal profile: a hard core in a soft halo. The width shrinks
// with the row's perspective scale (to a floor) so rear battens are thinner.
float battenProfile(float dx, float sc) {
  float a = abs(dx) / max(sc, 0.35);
  return exp(-a * a / 7.0) + 0.22 * exp(-a / 7.5);
}

// Past this many px (at scale 1) from a batten's centre its halo is under 1e-4.
const float BATTEN_REACH = 62.0;

vec3 encode(vec3 c) {
  c = max(c, vec3(0.0));
  vec3 low = c * 12.92;
  vec3 high = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
  return mix(low, high, step(vec3(0.0031308), c));
}
vec3 decode(vec3 c) {
  vec3 low = c / 12.92;
  vec3 high = pow((c + 0.055) / 1.055, vec3(2.4));
  return mix(low, high, step(vec3(0.04045), c));
}`;

const lightFragmentSource = (hazeInBytes: boolean) => `#version 300 es
${fragmentSharedSource}

uniform sampler2D uMask;
uniform sampler2D uHazeMap;
uniform vec2 uBacking;     // backing store, px
uniform vec2 uCss;         // layer size, CSS px
uniform vec2 uBody;        // body top, body height (CSS px)
uniform float uFlyBottom;  // fly space bottom, viewport coords
uniform float uStage;      // fly space bottom at scroll 0
uniform vec2 uVanish;      // vanishing point (scroll-0 wordmark center), CSS px
uniform vec4 uColumn;      // content box: left top right bottom
uniform vec4 uWordmark;
uniform vec4 uStripe;
uniform vec3 uBgRoot;      // cube root of linear sRGB, precomputed on the CPU
uniform vec3 uBgDeepRoot;
uniform vec3 uCeil;        // floor, wordmark, stripe (relative luminance)
uniform int uRowCount;
uniform vec3 uRowTruss[${maxRows}]; // linear truss color x row level x master
uniform vec3 uRowStrip[${maxRows}]; // linear strip color x row level x strip level x master
uniform vec3 uStructure;   // linear work light color x structure level x master
uniform vec3 uBackWall;    // linear back-wall color x backWallLevel x master
uniform vec3 uHaze;
uniform int uBattenCount;  // battens drawn: 12 at lg and up, none below
uniform vec4 uBattenPos[${maxBattens}];   // x, top, bottom, scale
uniform vec2 uBattenInfo[${maxBattens}];  // depth, in a gutter (1) or hung in the fly space (0)
uniform vec3 uBattenColor[${maxBattens}]; // linear batten color x chase level x row level x master
uniform vec2 uBattenFade[${maxBattens}];  // per-frame fade: color x, haze x
uniform int uHeadCount;    // hero heads drawn: 16 at lg and up, 8 below
uniform vec4 uHeadPos[${maxHeads}];   // x, y, scale, row
uniform vec4 uHeadDir[${maxHeads}];   // dir.x, dir.y, falloff per px of throw, intensity x master
uniform float uHeadLamp[${maxHeads}]; // 1 / lamp radius squared
uniform vec3 uRowBeam[${maxHeroRows}]; // each hero row's beam color, linear, at the wash peak
uniform vec3 uRowBeamBelow[${maxHeroRows}]; // each hero row's beam color below the fly space: its own, or the room haze's hue for a white fan
uniform float uRowPool[${maxHeroRows}]; // each hero row's share of the wordmark's pool
uniform int uLensCount;    // lenses drawn: 32 at lg and up, 24 below
uniform vec4 uLensPos[${maxLenses}];  // x, y, scale, reach
uniform vec3 uLensColor[${maxLenses}]; // linear lens color x chase level x row level x master
uniform vec2 uLensFade[${maxLenses}]; // per-frame fade: color x, haze x
uniform float uLensReachY; // below this y no lens light reaches
uniform vec2 uWallInfo;    // row 1's scale and depth, for the edge
uniform vec3 uWallEdge;    // linear haze color x density x master x wall level x edge gain

const float HEADROOM = ${renderHeadroom.toFixed(3)};
const float KNEE = ${softClampKnee.toFixed(3)};

// Compress linear light smoothly toward a ceiling, matching softClampToCeiling in color.ts.
vec3 softClamp(vec3 c, float ceiling) {
  if (ceiling <= 0.0) return vec3(0.0);
  float y = lum(c);
  float knee = ceiling * KNEE;
  if (y <= knee) return c;
  float headroom = ceiling - knee;
  float excess = y - knee;
  float target = min(ceiling, knee + (headroom * excess) / (excess + headroom));
  return c * (target / y);
}

// Blend between two luminance ceilings in log space so dark edges ease in
// perceptually instead of dropping off a cliff at the low end.
float mixCeil(float low, float high, float t) {
  return exp(mix(log(low), log(high), t));
}

// Smooth elliptical interior weight: 0 outside the inscribed ellipse (with
// inset on every side) and flat at its edge, so the wordmark catches an
// organic pool of light rather than a lit rectangle.
float ellipseWeight(vec2 p, vec4 r, float inset) {
  vec2 halfSize = 0.5 * (r.zw - r.xy) - vec2(inset);
  if (halfSize.x <= 0.0 || halfSize.y <= 0.0) return 0.0;
  vec2 center = 0.5 * (r.xy + r.zw);
  vec2 q = (p - center) / halfSize;
  float d2 = dot(q, q);
  if (d2 >= 1.0) return 0.0;
  float t = 1.0 - d2;
  // Scale down when the box is short (e.g. single-line phone wordmark) so the
  // rise over fewer pixels stays as gentle as on desktop.
  float room = smoothstep(14.0, 64.0, min(halfSize.x, halfSize.y));
  return t * t * room;
}

// Smooth interior weight of a narrow rect (the 8px hazard stripe).
float boxWeight(vec2 p, vec4 r, float inset, float feather) {
  float dx = min(p.x - r.x, r.z - p.x);
  float dy = min(p.y - r.y, r.w - p.y);
  return ramp(dx, inset, feather) * ramp(dy, inset, feather);
}

// The body background, repainted because the canvas is opaque. It mixes in a
// cube-root (about OKLab) space, as the CSS gradient does.
vec3 background(vec2 p) {
  if (p.y < uBody.x - 0.5 || p.y > uBody.x + uBody.y + 0.5) {
    return uBgDeepRoot * uBgDeepRoot * uBgDeepRoot;
  }
  float t = (p.y - uBody.x) / max(uBody.y, 1.0);
  float u = clamp((t - 0.6) / 0.4, 0.0, 1.0);
  vec3 c = mix(uBgRoot, uBgDeepRoot, u);
  return c * c * c;
}

// The wordmark's pool: each beam's soft cone (angular width, radians) and how much of their sum the zone takes.
const float POOL_SIGMA = 0.4;
const float WORDMARK_POOL = 0.028;

out vec4 outColor;

void main() {
  vec2 p = vec2(gl_FragCoord.x, uBacking.y - gl_FragCoord.y) * (uCss / uBacking);
  vec3 bg = background(p);

  vec3 light = vec3(0.0);
  float stage = max(uStage, 120.0);

  // Blend smoothly between zone ceilings in log-luminance space. Each feather
  // runs inward from its zone's edge so the floor holds 0.0083 everywhere.
  float flyW = ramp(uFlyBottom - p.y, INSET, ${flyFeatherGlsl});
  float gutterW = ramp(outsideDistance(p, uColumn), INSET, 56.0);
  float openW = 1.0 - (1.0 - flyW) * (1.0 - gutterW);
  float wordmarkW = ellipseWeight(p, uWordmark, INSET);
  float stripeHalf = 0.5 * (uStripe.w - uStripe.y);
  float stripeW = boxWeight(p, uStripe, 2.0, max(min(8.0, stripeHalf - 2.0), 1.0));

  float ceiling = mixCeil(uCeil.x, 1.0, openW);
  ceiling = max(ceiling, mixCeil(uCeil.x, uCeil.y, wordmarkW));
  ceiling = max(ceiling, mixCeil(uCeil.x, uCeil.z, stripeW));
  ceiling *= HEADROOM;

  // Read the baked room structure mask and light it with aerial perspective.
  // The overhead ceiling structure belongs to the fly space, so it fades out
  // cleanly as the fly space scrolls past the top of the viewport.
  float ceilingFade = 1.0 - smoothstep(uFlyBottom - 48.0, uFlyBottom + 4.0, p.y);
  // The LED wall hangs in the fly space, so it scrolls away with it. Its faces
  // hide what is behind them: the truss and strips, the back wall, battens and lenses.
  vec2 wall = vec2(0.0);
  if (uWallCount > 0 && ceilingFade > 0.0) {
    wall = wallCover(p, max(uCss.x / uBacking.x, 1.0), max(2.0 * uWallInfo.x, 1.0));
  }
  float behindWall = 1.0 - wall.x * ceilingFade;
  vec4 mask = texture(uMask, gl_FragCoord.xy / uBacking);
  if (mask.r > 0.002 && ceilingFade > 0.0) {
    float maxIdx = max(float(uRowCount - 1), 1.0);
    float rf = clamp(mask.b * maxIdx, 0.0, maxIdx);
    int r0 = int(floor(rf));
    int r1 = min(r0 + 1, uRowCount - 1);
    vec3 rowColor = mix(uRowTruss[r0], uRowTruss[r1], fract(rf));
    float fog = 1.0 - exp(-1.65 * mask.b);
    float atten = mix(1.0, 0.2, fog);
    vec3 trussShow = mix(rowColor, uHaze * 0.5, fog * 0.72) * atten;
    light += (trussShow + uStructure * atten) * mask.r * ceilingFade;
  }
  if (mask.g > 0.002 && ceilingFade > 0.0) {
    float maxIdx = max(float(uRowCount - 1), 1.0);
    float rf = clamp(mask.a * maxIdx, 0.0, maxIdx);
    int r0 = int(floor(rf));
    int r1 = min(r0 + 1, uRowCount - 1);
    vec3 stripColor = mix(uRowStrip[r0], uRowStrip[r1], fract(rf));
    float fog = 1.0 - exp(-1.65 * mask.a);
    float atten = mix(1.0, 0.2, fog);
    // A dark strip stays dark: the haze it fades toward only lends to a lit one.
    float lit = smoothstep(0.0, 0.01, lum(stripColor));
    vec3 stripShow = mix(stripColor, uHaze * 0.6 * lit, fog * 0.45) * atten;
    light += stripShow * mask.g * ceilingFade;
  }

  // Back-wall wash glowing at the vanishing point, behind the wordmark,
  // faded toward the room's haze color with depth so the far wall sits in fog.
  if (uBackWall.r + uBackWall.g + uBackWall.b > 0.0) {
    vec3 backWallHazed = mix(uBackWall, uHaze, 0.32);
    // Upper horizon mist in the fly space where the back truss rows dissolve.
    vec2 bwFly = (p - uVanish) / vec2(max(0.32 * uCss.x, 170.0), max(0.42 * stage, 120.0));
    light += backWallHazed * exp(-dot(bwFly, bwFly) * 1.35) * 0.28 * ceilingFade;
    // Soft glow behind the wordmark itself, staying gentle across the wordmark-floor edge.
    float wordmarkOnScreen = smoothstep(-40.0, 60.0, uWordmark.w);
    vec2 wmCenter = 0.5 * (uWordmark.xy + uWordmark.zw);
    float wmHalfW = max(0.55 * (uWordmark.z - uWordmark.x), 140.0);
    float wmHalfH = max(0.75 * (uWordmark.w - uWordmark.y), 68.0);
    vec2 bwWord = (p - wmCenter) / vec2(wmHalfW, wmHalfH);
    light += backWallHazed * exp(-dot(bwWord, bwWord) * 1.6) * 0.058 * wordmarkOnScreen;
  }

  // Battens hang from the truss ends. The gutter ones run on below the fly
  // space, so the room continues while the page scrolls; the rest hang in the
  // fly space and scroll away with it. All thin into the haze with depth.
  float battenGlow = uBattenCount > 0
    ? 0.18 + 0.82 * exp(-p.y / (0.5 * uCss.y))
    : 0.0;
  for (int i = 0; i < ${maxBattens}; i++) {
    vec4 pos = uBattenPos[i];
    vec3 color = uBattenColor[i];
    float reach = BATTEN_REACH * max(pos.w, 0.35);
    float dx = p.x - pos.x;
    if (abs(dx) > reach || p.y < pos.y - 2.0 || p.y > pos.z + 2.0) continue;
    vec2 info = uBattenInfo[i];
    float ends = smoothstep(pos.y - 1.0, pos.y + 5.0, p.y)
      * (1.0 - smoothstep(pos.z - 6.0, pos.z + 1.0, p.y));
    vec2 fade = uBattenFade[i];
    vec3 battenShow = color * fade.x + uHaze * 0.6 * fade.y;
    float hung = mix(ceilingFade, 1.0, info.y);
    light += battenShow * battenProfile(dx, pos.w) * ends * battenGlow * hung;
  }
  light *= behindWall;
  // The edge catches the room's haze, and the work light under house lights, and thins with depth like the truss.
  if (wall.y > 0.0) {
    float wallAtten = mix(1.0, 0.2, 1.0 - exp(-1.65 * uWallInfo.y));
    light += (uWallEdge + uStructure) * wallAtten * wall.y * ceilingFade;
  }
  // Hero beams run the whole height of the viewport. Behind the content column
  // they carry on as a floor tint, so they read as passing behind the content.
  // Across the open zone's feather they ease between full strength and that
  // tint with the cube of the zone's own ramp: a full-strength beam meeting the
  // log-space ceiling feather would clamp into a hard step at the column edge.
  vec3 beamLight = vec3(0.0);
  vec3 poolLight = vec3(0.0);
  for (int i = 0; i < ${maxHeads}; i++) {
    vec4 pos = uHeadPos[i];
    vec4 dir = uHeadDir[i];
    float level = dir.w;
    vec2 toHead = p - pos.xy;
    float along = dot(toHead, dir.xy);
    float cross = abs(toHead.x * dir.y - toHead.y * dir.x);
    float denom = along + 28.0;
    float core = 0.0;
    // Past three core sigmas the core is under exp(-9) of its peak.
    if (along > 0.0 && cross <= 3.0 * CORE_SIGMA * denom) {
      float phi2 = (cross * cross) / (denom * denom);
      core = level * smoothstep(0.0, 36.0, along)
        * exp(-phi2 / (CORE_SIGMA * CORE_SIGMA) - along * dir.z);
    }
    vec3 beamColor = uRowBeam[int(pos.w)];
    // The lamp hangs from the truss, so it scrolls away with the fly space.
    // Past four lamp radii its glow is under exp(-16) of its peak.
    float toHead2 = dot(toHead, toHead);
    float lamp = 0.0;
    if (toHead2 * uHeadLamp[i] < 16.0) {
      lamp = level * exp(-toHead2 * uHeadLamp[i]) * ceilingFade;
    }
    // A white fan reads grey down the gutters against a colored room, so below
    // the fly space its beam takes the room haze's hue at its own luminance.
    vec3 coreColor = mix(uRowBeamBelow[int(pos.w)], beamColor, ceilingFade);
    beamLight += coreColor * core * 0.7 + beamColor * lamp * 0.8;
    // A wide, soft cone of the same beam, only where the wordmark can take it.
    if (wordmarkW > 0.0 && along > 0.0) {
      float poolPhi = cross / denom;
      poolLight += beamColor * uRowPool[int(pos.w)] * level * smoothstep(0.0, 36.0, along)
        * exp(-(poolPhi * poolPhi) / (POOL_SIGMA * POOL_SIGMA) - along * dir.z);
    }
  }
  float beamAllow = mix(BEAM_FLOOR_SHARE, 1.0, openW * openW * openW);
  // The crisp cores and the lamps stay out of the wordmark zone, where its higher
  // ceiling would let a converged apex of cores show as a spike. The wordmark
  // takes a wide soft cone of each beam instead: where they meet it stands in a
  // pool of the beams' color, and the pool is smooth, so the edge into the floor holds.
  light += beamLight * beamAllow * (1.0 - smoothstep(0.0, 0.1, wordmarkW));
  light += poolLight * WORDMARK_POOL * wordmarkW * wordmarkW * wordmarkW;

  // Lenses hang in the fly space, so they fade out with it, and thin into the
  // haze with depth the way the strips do.
  if (uLensCount > 0 && p.y < uLensReachY && ceilingFade > 0.0) {
    for (int i = 0; i < ${maxLenses}; i++) {
      vec4 pos = uLensPos[i];
      vec3 color = uLensColor[i];
      vec2 d = p - pos.xy;
      float reach = pos.w;
      if (abs(d.x) > reach || d.y < -reach || d.y > 2.2 * reach) continue;
      vec3 shape = lensShape(d, pos.z);
      vec2 fade = uLensFade[i];
      vec3 hazed = color * fade.x + uHaze * 0.6 * fade.y;
      float point = shape.x * 0.9 + shape.y * 0.34 + shape.z * 0.3;
      light += hazed * point * ceilingFade * behindWall;
    }
  }

  // The soft haze and floor spill arrive upsampled from their quarter-res pass.
  vec3 hazeSample = texture(uHazeMap, gl_FragCoord.xy / uBacking).rgb;
  light += ${hazeInBytes ? "decode(hazeSample)" : "hazeSample"};

  // Soft-clamp the added light, never the concrete background, so hue holds
  // and the floor never goes darker than --color-bg.
  float lightCeiling = max(ceiling - lum(bg), 0.0);
  outColor = vec4(encode(bg + softClamp(light, lightCeiling)), 1.0);
}`;

/**
 * Haze pass: everything soft and low-frequency — the depth wash, the light
 * beams and lenses throw into the haze, and the floor spill — drawn at a
 * quarter of the backing resolution and upsampled by the light pass.
 */
const hazeFragmentSource = (hazeInBytes: boolean) => `#version 300 es
${fragmentSharedSource}

uniform vec2 uBacking;     // quarter-resolution backing store, px
uniform vec2 uCss;         // layer size, CSS px
uniform float uFlyBottom;  // fly space bottom, viewport coords
uniform float uStage;      // fly space bottom at scroll 0
uniform vec4 uColumn;      // content box: left top right bottom
uniform vec3 uHaze;
uniform vec3 uFloorHaze;   // calibrated floor tint in haze color x density x master
uniform vec3 uFloorBattens; // calibrated gutter spill: the gutter battens' average light
uniform int uGutterBattenCount; // battens standing in a gutter
uniform int uHeadCount;    // hero heads drawn: 16 at lg and up, 8 below
uniform vec4 uHeadPos[${maxHeads}];   // x, y, scale, row
uniform vec4 uHeadDir[${maxHeads}];   // dir.x, dir.y, falloff per px of throw, intensity x master
uniform vec3 uRowBeamNear[${maxHeroRows}]; // beam color near the lamp
uniform vec3 uRowBeamFar[${maxHeroRows}]; // beam hue at the haze's luminance
uniform int uLensCount;    // lenses drawn: 32 at lg and up, 24 below
uniform vec4 uLensPos[${maxLenses}];  // x, y, scale, reach
uniform float uLensGlow[${maxLenses}]; // haze light per lens, precomputed from its color
uniform float uLensReachY; // below this y no lens light reaches
uniform float uHazeNear;   // near haze layer phase in radians (0..2pi)
uniform float uHazeFar;    // far haze layer phase in radians (0..2pi)

out vec4 outHaze;

void main() {
  vec2 p = vec2(gl_FragCoord.x, uBacking.y - gl_FragCoord.y) * (uCss / uBacking);
  vec3 light = vec3(0.0);
  // Each haze layer drifts round a closed circle of its own phase, so it repeats exactly.
  vec2 nearDrift = vec2(cos(uHazeNear), sin(uHazeNear)) * 0.65;
  vec2 farDrift = vec2(cos(uHazeFar), sin(uHazeFar)) * 0.65;
  float stage = max(uStage, 120.0);
  float ceilingFade = 1.0 - smoothstep(uFlyBottom - 48.0, uFlyBottom + 4.0, p.y);
  // Behind an LED wall section the depth wash and the lens glow are hidden. The
  // beams' glow in front and the floor spill stay.
  float openToWall = 1.0;
  if (uWallCount > 0 && ceilingFade > 0.0) {
    openToWall = 1.0 - wallCover(p, max(uCss.x / uBacking.x, 1.0), 1.0).x * ceilingFade;
  }

  if (uHaze.r + uHaze.g + uHaze.b > 0.0 && ceilingFade > 0.0) {
    float depthWash = exp(-max(p.y - 0.58 * stage, 0.0) / (0.28 * stage))
      * smoothstep(0.0, 0.48 * stage, p.y);
    float fogNoise = 0.8 + 0.4 * fbm(p / 210.0 + nearDrift * 0.6, 2);
    light += uHaze * depthWash * fogNoise * 0.22 * ceilingFade * openToWall;
  }

  // Light the beams and lenses throw into the haze. See beamHazeNearGain.
  float flyW = ramp(uFlyBottom - p.y, INSET, ${flyFeatherGlsl});
  vec3 beamHaze = vec3(0.0);
  float hazeLight = 0.0;
  for (int i = 0; i < ${maxHeads}; i++) {
    vec4 pos = uHeadPos[i];
    vec4 dir = uHeadDir[i];
    if (dir.w <= 0.0) continue;
    float scatter = heroBeamScatter(p, pos, dir);
    if (scatter <= 0.0) continue;
    int row = int(pos.w);
    float near = heroBeamNearness(p, pos, dir) * flyW;
    beamHaze += mix(uRowBeamFar[row] * BEAM_HAZE_FAR_GAIN, uRowBeamNear[row] * BEAM_HAZE_NEAR_GAIN, near)
      * scatter;
  }
  if (uLensCount > 0 && p.y < uLensReachY && ceilingFade > 0.0) {
    for (int i = 0; i < ${maxLenses}; i++) {
      vec4 pos = uLensPos[i];
      float glow = uLensGlow[i];
      if (glow <= 0.0) continue;
      vec2 d = p - pos.xy;
      float reach = pos.w;
      if (abs(d.x) > reach || d.y < -reach || d.y > 2.2 * reach) continue;
      hazeLight += lensShape(d, pos.z).y * glow;
    }
  }
  float gutterW = ramp(outsideDistance(p, uColumn), INSET, 56.0);
  float openW = 1.0 - (1.0 - flyW) * (1.0 - gutterW);
  float openShare = mix(BEAM_FLOOR_SHARE, 1.0, openW * openW * openW);
  hazeLight *= openShare * openToWall;
  beamHaze *= openShare;

  // Haze shows only where light falls on it, in two layers: a larger, slower
  // near layer and a finer, slower-still far one.
  if ((hazeLight > 1e-4 || lum(beamHaze) > 1e-4) && uHaze.r + uHaze.g + uHaze.b > 0.0) {
    float nearNoise = fbm(p / 300.0 + nearDrift, 2);
    float farNoise = fbm(p / 110.0 + farDrift, 3);
    float haze = 0.35 + 1.3 * (0.55 * nearNoise + 0.45 * farNoise);
    light += (uHaze * hazeLight + beamHaze) * haze * 0.18;
  }

  // Room haze spilling softly into the floor: strongest next to the fly space
  // and the lit gutters, fading toward the middle of the column and down the
  // page. Kept near the floor budget so crossing zone boundaries never steps.
  float dyFloor = max(p.y - uFlyBottom, 0.0);
  float dxEdge = max(min(p.x - uColumn.x, uColumn.z - p.x), 0.0);
  float colHalf = max(0.5 * (uColumn.z - uColumn.x), 1.0);
  float centerness = clamp(dxEdge / colHalf, 0.0, 1.0);
  float topSpill = exp(-dyFloor / mix(340.0, 150.0, centerness));
  float sideSpill = uGutterBattenCount > 0
    ? exp(-dxEdge / 160.0) * (0.28 + 0.72 * exp(-p.y / (0.65 * uCss.y)))
    : 0.0;
  float totalSpill = 1.0 - (1.0 - topSpill) * (1.0 - sideSpill);
  vec3 spillColor = (uFloorHaze * topSpill + uFloorBattens * sideSpill) / max(topSpill + sideSpill, 1e-4);
  float roomNoise = 0.9 + 0.2 * fbm(p / 220.0 + nearDrift * 0.5, 2);
  light += spillColor * totalSpill * 0.96 * roomNoise;

  // The light pass adds this back to linear light before its soft clamp.
  outHaze = vec4(${hazeInBytes ? "encode(light)" : "light"}, 1.0);
}`;

const bakeUniformNames = [
  "uBacking",
  "uCss",
  "uRowCount",
  "uRows",
  "uSpineCount",
  "uSpines",
  "uRowHalfChord",
  "uStripCount",
  "uStrips",
] as const;

const lightUniformNames = [
  "uMask",
  "uHazeMap",
  "uBacking",
  "uCss",
  "uBody",
  "uFlyBottom",
  "uStage",
  "uVanish",
  "uColumn",
  "uWordmark",
  "uStripe",
  "uBgRoot",
  "uBgDeepRoot",
  "uCeil",
  "uRowCount",
  "uRowTruss",
  "uRowStrip",
  "uStructure",
  "uBackWall",
  "uHaze",
  "uBattenCount",
  "uBattenPos",
  "uBattenInfo",
  "uBattenColor",
  "uBattenFade",
  "uHeadCount",
  "uHeadPos",
  "uHeadDir",
  "uHeadLamp",
  "uRowBeam",
  "uRowBeamBelow",
  "uRowPool",
  "uLensCount",
  "uLensPos",
  "uLensColor",
  "uLensFade",
  "uLensReachY",
  "uWallCount",
  "uWallRects",
  "uWallInfo",
  "uWallEdge",
] as const;

const hazeUniformNames = [
  "uBacking",
  "uCss",
  "uFlyBottom",
  "uStage",
  "uColumn",
  "uHaze",
  "uFloorHaze",
  "uFloorBattens",
  "uGutterBattenCount",
  "uHeadCount",
  "uHeadPos",
  "uHeadDir",
  "uRowBeamNear",
  "uRowBeamFar",
  "uLensCount",
  "uLensPos",
  "uLensGlow",
  "uLensReachY",
  "uHazeNear",
  "uHazeFar",
  "uWallCount",
  "uWallRects",
] as const;

type BakeUniformName = (typeof bakeUniformNames)[number];
type LightUniformName = (typeof lightUniformNames)[number];
type HazeUniformName = (typeof hazeUniformNames)[number];

type Resources = {
  bakeProgram: WebGLProgram;
  bakeUniforms: Record<BakeUniformName, WebGLUniformLocation | null>;
  lightProgram: WebGLProgram;
  lightUniforms: Record<LightUniformName, WebGLUniformLocation | null>;
  hazeProgram: WebGLProgram;
  hazeUniforms: Record<HazeUniformName, WebGLUniformLocation | null>;
  fbo: WebGLFramebuffer;
  maskTexture: WebGLTexture;
  hazeFbo: WebGLFramebuffer;
  hazeTexture: WebGLTexture;
  hazeHalfFloat: boolean;
};

type BakeKey = {
  backingW: number;
  backingH: number;
  viewportW: number;
  viewportH: number;
  stageBottom: number;
  vanishX: number;
  vanishY: number;
};

const nearlyEqual = (a: number, b: number) => Math.abs(a - b) < 0.5;

function bakeKeysEqual(a: BakeKey, b: BakeKey) {
  return (
    a.backingW === b.backingW &&
    a.backingH === b.backingH &&
    a.viewportW === b.viewportW &&
    a.viewportH === b.viewportH &&
    nearlyEqual(a.stageBottom, b.stageBottom) &&
    nearlyEqual(a.vanishX, b.vanishX) &&
    nearlyEqual(a.vanishY, b.vanishY)
  );
}

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
}

function linkProgram(
  gl: WebGL2RenderingContext,
  vertex: WebGLShader,
  fragmentSource: string,
): WebGLProgram | null {
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  if (!fragment || !program) {
    if (fragment) gl.deleteShader(fragment);
    if (program) gl.deleteProgram(program);
    return null;
  }
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function build(gl: WebGL2RenderingContext): Resources | null {
  const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
  if (!vertex) return null;
  const hazeHalfFloat =
    (gl.getExtension("EXT_color_buffer_float") ??
      gl.getExtension("EXT_color_buffer_half_float")) !== null;
  const bakeProgram = linkProgram(gl, vertex, bakeFragmentSource);
  const lightProgram = linkProgram(gl, vertex, lightFragmentSource(!hazeHalfFloat));
  const hazeProgram = linkProgram(gl, vertex, hazeFragmentSource(!hazeHalfFloat));
  gl.deleteShader(vertex);
  const fbo = gl.createFramebuffer();
  const maskTexture = gl.createTexture();
  const hazeFbo = gl.createFramebuffer();
  const hazeTexture = gl.createTexture();
  if (
    !bakeProgram ||
    !lightProgram ||
    !hazeProgram ||
    !fbo ||
    !maskTexture ||
    !hazeFbo ||
    !hazeTexture
  ) {
    if (bakeProgram) gl.deleteProgram(bakeProgram);
    if (lightProgram) gl.deleteProgram(lightProgram);
    if (hazeProgram) gl.deleteProgram(hazeProgram);
    if (fbo) gl.deleteFramebuffer(fbo);
    if (maskTexture) gl.deleteTexture(maskTexture);
    if (hazeFbo) gl.deleteFramebuffer(hazeFbo);
    if (hazeTexture) gl.deleteTexture(hazeTexture);
    return null;
  }

  for (const texture of [maskTexture, hazeTexture]) {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  gl.bindTexture(gl.TEXTURE_2D, null);

  const bakeUniforms = Object.fromEntries(
    bakeUniformNames.map((name) => [name, gl.getUniformLocation(bakeProgram, name)]),
  ) as Resources["bakeUniforms"];
  const lightUniforms = Object.fromEntries(
    lightUniformNames.map((name) => [name, gl.getUniformLocation(lightProgram, name)]),
  ) as Resources["lightUniforms"];
  const hazeUniforms = Object.fromEntries(
    hazeUniformNames.map((name) => [name, gl.getUniformLocation(hazeProgram, name)]),
  ) as Resources["hazeUniforms"];

  return {
    bakeProgram,
    bakeUniforms,
    lightProgram,
    lightUniforms,
    hazeProgram,
    hazeUniforms,
    fbo,
    maskTexture,
    hazeFbo,
    hazeTexture,
    hazeHalfFloat,
  };
}

function rgbTuple({ r, g, b }: LinearRgb): [number, number, number] {
  return [r, g, b];
}

function scaled(color: Oklch, level: number, peak = Infinity): [number, number, number] {
  const { r, g, b } = clampToCeiling(nonNegativeLinear(color), peak);
  return [r * level, g * level, b * level];
}

const linearLuminance = ([r, g, b]: [number, number, number]) =>
  0.2126 * r + 0.7152 * g + 0.0722 * b;

/** A fixture's aerial-perspective blend at a row's depth: direct light and haze share. */
function fogBlend(depth: number) {
  const fog = 1 - Math.exp(-1.65 * depth);
  const atten = 1 - 0.8 * fog;
  return { atten, hazeShare: fog * 0.45 };
}

function smoothstepValue(edge0: number, edge1: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

const rectUniform = ({ left, top, right, bottom }: RigZones["column"]) =>
  [left, top, right, bottom] as const;

/**
 * The WebGL2 rig. The caller sizes the canvas (backing store = viewport x
 * scale). Static room structure is baked into an RGBA8 mask texture on mount,
 * resize, and context restore; each frame reads the mask and lights it.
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

  const bgRoot = scaled(themeTokens.bg, 1).map((v) => Math.cbrt(v)) as [
    number,
    number,
    number,
  ];
  const bgDeepRoot = scaled(themeTokens["bg-deep"], 1).map((v) => Math.cbrt(v)) as [
    number,
    number,
    number,
  ];
  const headPosData = new Float32Array(maxHeads * 4);
  const headDirData = new Float32Array(maxHeads * 4);
  const headLampData = new Float32Array(maxHeads);
  const rowBeamData = new Float32Array(maxHeroRows * 3);
  const rowBeamBelowData = new Float32Array(maxHeroRows * 3);
  const rowPoolData = new Float32Array(maxHeroRows);
  const rowBeamNearData = new Float32Array(maxHeroRows * 3);
  const rowBeamFarData = new Float32Array(maxHeroRows * 3);
  const lensPosData = new Float32Array(maxLenses * 4);
  const lensColorData = new Float32Array(maxLenses * 3);
  const lensFadeData = new Float32Array(maxLenses * 2);
  const lensGlowData = new Float32Array(maxLenses);
  const battenPosData = new Float32Array(maxBattens * 4);
  const battenInfoData = new Float32Array(maxBattens * 2);
  const battenColorData = new Float32Array(maxBattens * 3);
  const battenFadeData = new Float32Array(maxBattens * 2);
  const rowData = new Float32Array(maxRows * 4);
  const spineData = new Float32Array(maxSpines * 4);
  const rowChordData = new Float32Array(maxRows);
  const stripData = new Float32Array(maxRows * 4);
  const rowTrussData = new Float32Array(maxRows * 3);
  const rowStripData = new Float32Array(maxRows * 3);
  const wallRectData = new Float32Array(ledWallSections * 4);
  const degToRad = Math.PI / 180;

  let lastBake: BakeKey | null = null;
  let maskSize = { width: 0, height: 0 };
  let hazeSize = { width: 0, height: 0 };

  function bakeRoom(
    ctx: WebGL2RenderingContext,
    res: Resources,
    room: RoomGeometry,
    viewport: { width: number; height: number },
  ) {
    const width = Math.max(1, canvas.width);
    const height = Math.max(1, canvas.height);

    ctx.bindTexture(ctx.TEXTURE_2D, res.maskTexture);
    if (maskSize.width !== width || maskSize.height !== height) {
      ctx.texImage2D(
        ctx.TEXTURE_2D,
        0,
        ctx.RGBA8,
        width,
        height,
        0,
        ctx.RGBA,
        ctx.UNSIGNED_BYTE,
        null,
      );
      maskSize = { width, height };
    }

    ctx.bindFramebuffer(ctx.FRAMEBUFFER, res.fbo);
    ctx.framebufferTexture2D(
      ctx.FRAMEBUFFER,
      ctx.COLOR_ATTACHMENT0,
      ctx.TEXTURE_2D,
      res.maskTexture,
      0,
    );
    ctx.disable(ctx.BLEND);
    ctx.viewport(0, 0, width, height);
    ctx.useProgram(res.bakeProgram);

    rowData.fill(0);
    rowChordData.fill(0);
    for (let i = 0; i < Math.min(room.rows.length, maxRows); i += 1) {
      const row = room.rows[i]!;
      rowData[i * 4] = row.left;
      rowData[i * 4 + 1] = row.right;
      rowData[i * 4 + 2] = row.y;
      rowData[i * 4 + 3] = row.scale;
      rowChordData[i] = row.halfChord;
    }

    spineData.fill(0);
    for (let i = 0; i < Math.min(room.spines.length, maxSpines); i += 1) {
      const spine = room.spines[i]!;
      spineData[i * 4] = spine.start.x;
      spineData[i * 4 + 1] = spine.start.y;
      spineData[i * 4 + 2] = spine.end.x;
      spineData[i * 4 + 3] = spine.end.y;
    }

    stripData.fill(0);
    for (let i = 0; i < Math.min(room.strips.length, maxRows); i += 1) {
      const strip = room.strips[i]!;
      stripData[i * 4] = strip.left;
      stripData[i * 4 + 1] = strip.right;
      stripData[i * 4 + 2] = strip.y;
      stripData[i * 4 + 3] = strip.scale;
    }

    const u = res.bakeUniforms;
    ctx.uniform2f(u.uBacking, width, height);
    ctx.uniform2f(u.uCss, viewport.width, viewport.height);
    ctx.uniform1i(u.uRowCount, Math.min(room.rows.length, maxRows));
    ctx.uniform4fv(u.uRows, rowData);
    ctx.uniform1i(u.uSpineCount, Math.min(room.spines.length, maxSpines));
    ctx.uniform4fv(u.uSpines, spineData);
    ctx.uniform1fv(u.uRowHalfChord, rowChordData);
    ctx.uniform1i(u.uStripCount, Math.min(room.strips.length, maxRows));
    ctx.uniform4fv(u.uStrips, stripData);

    ctx.drawArrays(ctx.TRIANGLES, 0, 3);
    ctx.bindFramebuffer(ctx.FRAMEBUFFER, null);
  }

  return {
    draw({ state, zones, master, viewport }) {
      if (!resources) return;
      const room = computeRoom(viewport, zones);
      const bakeKey: BakeKey = {
        backingW: canvas.width,
        backingH: canvas.height,
        viewportW: viewport.width,
        viewportH: viewport.height,
        stageBottom: zones.stageBottom,
        vanishX: room.vanish.x,
        vanishY: room.vanish.y,
      };
      if (!lastBake || !bakeKeysEqual(lastBake, bakeKey)) {
        bakeRoom(gl, resources, room, viewport);
        lastBake = bakeKey;
      }

      const { lightProgram, lightUniforms: uniforms, maskTexture } = resources;
      const { column } = zones;
      const frontRow = state.rows[0]!;
      const hazeRgb = scaled(state.room.haze, state.haze.density * master, washPeak);
      // Each hero head's position, direction and falloff, once per frame instead of per pixel.
      const heads = room.heads.slice(0, maxHeads);
      headPosData.fill(0);
      headDirData.fill(0);
      headLampData.fill(0);
      heads.forEach((placed, i) => {
        const head = state.heads[placed.row * headsPerRow + placed.index];
        // The program says how far the beam has tilted upstage and gathered; the
        // room says where the vanishing point and the converge point are.
        const pan =
          aimedPan(
            { pan: head?.pan ?? 0, tilt: head?.tilt ?? 0, converge: head?.converge ?? 0 },
            placed,
            room,
          ) * degToRad;
        const tilt = (head?.tilt ?? 0) * degToRad;
        // The throw runs to the bottom of the viewport; a head tilted upstage
        // foreshortens it, so its beam thins a little faster.
        const throwPx = Math.max(viewport.height - placed.y, 240);
        const lampR = 3 * placed.scale + 2;
        headPosData.set([placed.x, placed.y, placed.scale, placed.row], i * 4);
        headDirData.set(
          [
            Math.sin(pan),
            Math.cos(pan),
            (1 + 1.5 * Math.sin(tilt)) / throwPx,
            (head?.intensity ?? 0) * master,
          ],
          i * 4,
        );
        headLampData[i] = 1 / (lampR * lampR);
      });
      rowBeamData.fill(0);
      rowPoolData.fill(1);
      rowBeamNearData.fill(0);
      rowBeamFarData.fill(0);
      for (let row = 0; row < maxHeroRows; row += 1) {
        const colors = (state.rows[row] ?? frontRow).colors;
        const beam = scaled(colors.beams, 1, washPeak);
        rowBeamData.set(beam, row * 3);
        const whiteFan = isWhiteOverColor(colors);
        if (whiteFan) rowPoolData[row] = whiteFanPoolShare;
        const below = whiteFan ? scaleToLuminance(state.room.haze, linearLuminance(beam)) : null;
        rowBeamBelowData.set(below ? [below.r, below.g, below.b] : beam, row * 3);
        // What the haze takes from a beam: its color at the wash peak, scaled like the room haze.
        const glow = scaled(colors.beams, state.haze.density * master, washPeak);
        rowBeamNearData.set(glow, row * 3);
        // The far glow is that hue at no more than the room haze's luminance,
        // so gutters and floor get what they got before. A white fan has no
        // hue to keep (it reads grey down the gutters against deep green), so
        // its far glow takes the room haze's hue at that same luminance.
        const farLuminance = Math.min(linearLuminance(hazeRgb), linearLuminance(glow));
        const beamFar = scaleToLuminance(colors.beams, farLuminance);
        const hazeShare = farLuminance / (linearLuminance(hazeRgb) || 1);
        const far = whiteFan
          ? [hazeRgb[0] * hazeShare, hazeRgb[1] * hazeShare, hazeRgb[2] * hazeShare]
          : [beamFar.r, beamFar.g, beamFar.b];
        rowBeamFarData.set(far, row * 3);
      }

      // Each lens's light: its row's lens color at the LED peak, at its chase level.
      const lenses = room.lenses.slice(0, maxLenses);
      lensPosData.fill(0);
      lensColorData.fill(0);
      lensFadeData.fill(0);
      lensGlowData.fill(0);
      let lensReachY = 0;
      lenses.forEach((placed, i) => {
        const row = state.rows[placed.row] ?? frontRow;
        const level = (row.lenses[placed.index] ?? 0) * row.level * master;
        const reach = 40 * placed.scale + 12;
        lensPosData.set([placed.x, placed.y, placed.scale, reach], i * 4);
        const lensColor = scaled(row.colors.lenses, level, ledPeak);
        lensColorData.set(lensColor, i * 3);
        const lit = linearLuminance(lensColor) > 0;
        const { atten, hazeShare } = fogBlend(placed.depth);
        lensFadeData.set(
          lit ? [atten * (1 - hazeShare), atten * hazeShare] : [0, 0],
          i * 2,
        );
        lensGlowData[i] = lit
          ? 0.7 * Math.min(linearLuminance(lensColor) / ledPeak, 1)
          : 0;
        // The shader drops a lens past 2.2 × its reach below it.
        lensReachY = Math.max(lensReachY, placed.y + 2.2 * reach);
      });

      // Each batten's light: its row's batten color at the LED peak, at the
      // row's chase level. The gutter ones also spill onto the floor, so they
      // set the calibrated gutter tint: the average of what each one adds.
      const battens = room.battens.slice(0, maxBattens);
      battenPosData.fill(0);
      battenInfoData.fill(0);
      battenColorData.fill(0);
      battenFadeData.fill(0);
      const gutterSpill = { r: 0, g: 0, b: 0 };
      let gutterBattenCount = 0;
      battens.forEach((placed, i) => {
        const row = state.rows[placed.row] ?? frontRow;
        const level = row.batten * row.level * master;
        battenPosData.set([placed.x, placed.top, placed.bottom, placed.scale], i * 4);
        battenInfoData.set([placed.depth, placed.inGutter ? 1 : 0], i * 2);
        const battenColor = scaled(row.colors.battens, level, ledPeak);
        battenColorData.set(battenColor, i * 3);
        const { atten, hazeShare } = fogBlend(placed.depth);
        const lit = smoothstepValue(0, 0.01, linearLuminance(battenColor));
        battenFadeData.set([atten * (1 - hazeShare), atten * hazeShare * lit], i * 2);
        if (placed.inGutter) {
          const spill = scaleToLuminance(row.colors.battens, floorLightBudget * level);
          gutterSpill.r += spill.r;
          gutterSpill.g += spill.g;
          gutterSpill.b += spill.b;
          gutterBattenCount += 1;
        }
      });
      const gutterShare = Math.max(gutterBattenCount, 1);

      // Per-row steel truss lighting: cool metallic highlight tinted by row/room light.
      // Steel is cold in every look, so it takes the work light's color, not the look's.
      const roomHazeRgb = clampToCeiling(nonNegativeLinear(state.room.haze), washPeak);
      const steel = scaled(state.structure.color, 0.34);
      rowTrussData.fill(0);
      rowStripData.fill(0);
      for (let i = 0; i < Math.min(room.rows.length, maxRows); i += 1) {
        const row = state.rows[i] ?? frontRow;
        const level = row.level * master;
        const strip = scaled(
          row.colors.strips,
          level * state.strips.level,
          ledPeak,
        );
        rowStripData.set(strip, i * 3);
        rowTrussData[i * 3] = (steel[0] * 0.55 + roomHazeRgb.r * 0.75) * level;
        rowTrussData[i * 3 + 1] = (steel[1] * 0.55 + roomHazeRgb.g * 0.75) * level;
        rowTrussData[i * 3 + 2] = (steel[2] * 0.55 + roomHazeRgb.b * 0.75) * level;
      }

      // The LED wall's sections from the room, and its edge: the room haze's color at a low level, dark with row 1.
      const wall = room.ledWall.slice(0, ledWallSections);
      wallRectData.fill(0);
      wall.forEach((section, i) => {
        wallRectData.set([section.left, section.top, section.right, section.bottom], i * 4);
      });
      const wallEdge = scaled(
        state.room.haze,
        state.haze.density * master * state.ledWall.level * wallEdgeGain,
        washPeak,
      );

      const floorHazeRgb = rgbTuple(
        scaleToLuminance(state.room.haze, floorLightBudget * state.haze.density * master),
      );
      const floorBattensRgb: [number, number, number] = [
        gutterSpill.r / gutterShare,
        gutterSpill.g / gutterShare,
        gutterSpill.b / gutterShare,
      ];

      // Haze pass: drawn at a quarter of the backing resolution, then upsampled by the light pass.
      const hazeWidth = Math.max(1, Math.ceil(canvas.width / 4));
      const hazeHeight = Math.max(1, Math.ceil(canvas.height / 4));
      if (hazeSize.width !== hazeWidth || hazeSize.height !== hazeHeight) {
        gl.bindTexture(gl.TEXTURE_2D, resources.hazeTexture);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          resources.hazeHalfFloat ? gl.RGBA16F : gl.RGBA8,
          hazeWidth,
          hazeHeight,
          0,
          gl.RGBA,
          resources.hazeHalfFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
          null,
        );
        hazeSize = { width: hazeWidth, height: hazeHeight };
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, resources.hazeFbo);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        resources.hazeTexture,
        0,
      );
      gl.disable(gl.BLEND);
      gl.viewport(0, 0, hazeWidth, hazeHeight);
      gl.useProgram(resources.hazeProgram);
      const hazeUniforms = resources.hazeUniforms;
      gl.uniform2f(hazeUniforms.uBacking, hazeWidth, hazeHeight);
      gl.uniform2f(hazeUniforms.uCss, viewport.width, viewport.height);
      gl.uniform1f(hazeUniforms.uFlyBottom, zones.flyBottom);
      gl.uniform1f(hazeUniforms.uStage, zones.stageBottom);
      gl.uniform4f(hazeUniforms.uColumn, ...rectUniform(column));
      gl.uniform3f(hazeUniforms.uHaze, ...hazeRgb);
      gl.uniform3f(hazeUniforms.uFloorHaze, ...floorHazeRgb);
      gl.uniform3f(hazeUniforms.uFloorBattens, ...floorBattensRgb);
      gl.uniform1i(hazeUniforms.uGutterBattenCount, gutterBattenCount);
      gl.uniform1i(hazeUniforms.uHeadCount, heads.length);
      gl.uniform4fv(hazeUniforms.uHeadPos, headPosData);
      gl.uniform4fv(hazeUniforms.uHeadDir, headDirData);
      gl.uniform3fv(hazeUniforms.uRowBeamNear, rowBeamNearData);
      gl.uniform3fv(hazeUniforms.uRowBeamFar, rowBeamFarData);
      gl.uniform1i(hazeUniforms.uLensCount, lenses.length);
      gl.uniform4fv(hazeUniforms.uLensPos, lensPosData);
      gl.uniform1fv(hazeUniforms.uLensGlow, lensGlowData);
      gl.uniform1f(hazeUniforms.uLensReachY, lensReachY);
      gl.uniform1i(hazeUniforms.uWallCount, wall.length);
      gl.uniform4fv(hazeUniforms.uWallRects, wallRectData);
      gl.uniform1f(hazeUniforms.uHazeNear, state.haze.nearDrift * 2 * Math.PI);
      gl.uniform1f(hazeUniforms.uHazeFar, state.haze.farDrift * 2 * Math.PI);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(lightProgram);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, maskTexture);
      gl.uniform1i(uniforms.uMask, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, resources.hazeTexture);
      gl.uniform1i(uniforms.uHazeMap, 1);
      gl.activeTexture(gl.TEXTURE0);

      gl.uniform2f(uniforms.uBacking, canvas.width, canvas.height);
      gl.uniform2f(uniforms.uCss, viewport.width, viewport.height);
      gl.uniform2f(uniforms.uBody, zones.body.top, zones.body.height);
      gl.uniform1f(uniforms.uFlyBottom, zones.flyBottom);
      gl.uniform1f(uniforms.uStage, zones.stageBottom);
      gl.uniform2f(uniforms.uVanish, room.vanish.x, room.vanish.y);
      gl.uniform4f(uniforms.uColumn, ...rectUniform(column));
      gl.uniform4f(uniforms.uWordmark, ...rectUniform(zones.wordmark));
      gl.uniform4f(uniforms.uStripe, ...rectUniform(zones.stripe));
      gl.uniform3f(uniforms.uBgRoot, ...bgRoot);
      gl.uniform3f(uniforms.uBgDeepRoot, ...bgDeepRoot);
      gl.uniform3f(
        uniforms.uCeil,
        zoneCeilings.floor,
        zoneCeilings.wordmark,
        zoneCeilings.stripe,
      );
      gl.uniform1i(uniforms.uRowCount, Math.min(room.rows.length, maxRows));
      gl.uniform3fv(uniforms.uRowTruss, rowTrussData);
      gl.uniform3fv(uniforms.uRowStrip, rowStripData);
      gl.uniform3f(
        uniforms.uStructure,
        ...scaled(state.structure.color, state.structure.level * master),
      );
      gl.uniform3f(
        uniforms.uBackWall,
        ...scaled(state.room.backWall, state.room.backWallLevel * master, washPeak),
      );
      gl.uniform3f(uniforms.uHaze, ...hazeRgb);
      gl.uniform1i(uniforms.uBattenCount, battens.length);
      gl.uniform4fv(uniforms.uBattenPos, battenPosData);
      gl.uniform2fv(uniforms.uBattenInfo, battenInfoData);
      gl.uniform3fv(uniforms.uBattenColor, battenColorData);
      gl.uniform2fv(uniforms.uBattenFade, battenFadeData);
      gl.uniform1i(uniforms.uHeadCount, heads.length);
      gl.uniform4fv(uniforms.uHeadPos, headPosData);
      gl.uniform4fv(uniforms.uHeadDir, headDirData);
      gl.uniform1fv(uniforms.uHeadLamp, headLampData);
      gl.uniform3fv(uniforms.uRowBeam, rowBeamData);
      gl.uniform3fv(uniforms.uRowBeamBelow, rowBeamBelowData);
      gl.uniform1fv(uniforms.uRowPool, rowPoolData);
      gl.uniform1i(uniforms.uLensCount, lenses.length);
      gl.uniform4fv(uniforms.uLensPos, lensPosData);
      gl.uniform3fv(uniforms.uLensColor, lensColorData);
      gl.uniform2fv(uniforms.uLensFade, lensFadeData);
      gl.uniform1f(uniforms.uLensReachY, lensReachY);
      gl.uniform1i(uniforms.uWallCount, wall.length);
      gl.uniform4fv(uniforms.uWallRects, wallRectData);
      gl.uniform2f(uniforms.uWallInfo, wall[0]?.scale ?? 1, wall[0]?.depth ?? 0);
      gl.uniform3f(uniforms.uWallEdge, ...wallEdge);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },

    restore() {
      resources = build(gl);
      lastBake = null;
      maskSize = { width: 0, height: 0 };
      hazeSize = { width: 0, height: 0 };
      return resources !== null;
    },

    dispose() {
      if (resources) {
        gl.deleteProgram(resources.bakeProgram);
        gl.deleteProgram(resources.lightProgram);
        gl.deleteProgram(resources.hazeProgram);
        gl.deleteFramebuffer(resources.fbo);
        gl.deleteTexture(resources.maskTexture);
        gl.deleteFramebuffer(resources.hazeFbo);
        gl.deleteTexture(resources.hazeTexture);
      }
      resources = null;
      lastBake = null;
      maskSize = { width: 0, height: 0 };
      hazeSize = { width: 0, height: 0 };
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
