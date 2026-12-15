import { floorLightBudget, renderHeadroom, themeTokens, zoneCeilings } from "./ceilings";
import {
  clampToCeiling,
  nonNegativeLinear,
  scaleToLuminance,
  softClampKnee,
  type LinearRgb,
} from "./color";
import type { Oklch } from "./looks";
import type { RigState } from "./program";
import {
  computeRoom,
  convergedPan,
  headsPerRow,
  maxRoomBattens,
  maxRoomHeads,
  maxRoomLenses,
  maxRoomRows,
  maxRoomSpines,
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
  /** Backing-store pixels per CSS px: half the device pixel ratio. */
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
 * Battens, strips and lenses share a luminance peak at red's, so Green rig's
 * green and Cold's cold white light no harder than Red room's red.
 */
const ledPeak = 0.19;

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

const lightFragmentSource = `#version 300 es
precision highp float;
precision highp int;

uniform sampler2D uMask;
uniform vec2 uBacking;     // backing store, px
uniform vec2 uCss;         // layer size, CSS px
uniform vec2 uBody;        // body top, body height (CSS px)
uniform float uFlyBottom;  // fly space bottom, viewport coords
uniform float uStage;      // fly space bottom at scroll 0
uniform vec2 uVanish;      // vanishing point (scroll-0 wordmark center), CSS px
uniform vec4 uColumn;      // content box: left top right bottom
uniform vec4 uWordmark;
uniform vec4 uStripe;
uniform vec3 uBg;          // linear sRGB
uniform vec3 uBgDeep;
uniform vec3 uCeil;        // floor, wordmark, stripe (relative luminance)
uniform int uRowCount;
uniform vec3 uRowTruss[${maxRows}]; // linear truss color x row level x master
uniform vec3 uRowStrip[${maxRows}]; // linear strip color x row level x strip level x master
uniform vec3 uStructure;   // linear work light color x structure level x master
uniform vec3 uBackWall;    // linear back-wall color x backWallLevel x master
uniform vec3 uHaze;
uniform vec3 uFloorHaze;   // calibrated floor tint in haze color x density x master
uniform vec3 uFloorBattens; // calibrated gutter spill: the gutter battens' average light
uniform int uGutterBattenCount; // battens standing in a gutter
uniform int uBattenCount;  // battens drawn: 12 at lg and up, none below
uniform vec4 uBattenPos[${maxBattens}];   // x, top, bottom, scale
uniform vec2 uBattenInfo[${maxBattens}];  // depth, in a gutter (1) or hung in the fly space (0)
uniform vec3 uBattenColor[${maxBattens}]; // linear batten color x chase level x row level x master
uniform int uHeadCount;    // hero heads drawn: 16 at lg and up, 8 below
uniform vec4 uHeadPos[${maxHeads}];   // x, y, scale, row
uniform vec4 uHeadDir[${maxHeads}];   // dir.x, dir.y, falloff per px of throw, intensity x master
uniform vec3 uRowBeam[${maxHeroRows}]; // each hero row's beam color, linear, at the wash peak
uniform int uLensCount;    // lenses drawn: 32 at lg and up, 24 below
uniform vec4 uLensPos[${maxLenses}];  // x, y, scale, depth
uniform vec3 uLensColor[${maxLenses}]; // linear lens color x chase level x row level x master
uniform float uLensReachY; // below this y no lens light reaches
uniform float uHazeNear;   // near haze layer phase in radians (0..2pi)
uniform float uHazeFar;    // far haze layer phase in radians (0..2pi)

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

const float CORE_SIGMA = 0.022;
// The share of a beam left behind the content column, where it is a floor tint.
const float BEAM_FLOOR_SHARE = 0.02;
// The wordmark's pool: each beam's soft cone (angular width, radians) and how much of their sum the zone takes.
const float POOL_SIGMA = 0.2;
const float WORDMARK_POOL = 0.005;
const float SCATTER_SIGMA = 0.075;
// Past this angle the scatter is under exp(-9) of its peak, so the beam is skipped.
const float BEAM_CUTOFF = 3.0 * SCATTER_SIGMA;

// One hero head's beam: a tight core (x) inside a wider scatter cone that
// lights the haze (y). Both are strongest at the head. The scatter thins and
// narrows along the throw, and still holds a third of its strength at the
// bottom of the viewport.
vec2 heroBeam(vec2 p, vec4 pos, vec4 dir) {
  vec2 v = p - pos.xy;
  float along = dot(v, dir.xy);
  if (along <= 0.0) return vec2(0.0);
  float phi = abs(v.x * dir.y - v.y * dir.x) / (along + 28.0);
  if (phi > BEAM_CUTOFF) return vec2(0.0);
  float phi2 = phi * phi;
  float fall = along * dir.z;
  float scatterSigma = SCATTER_SIGMA * (1.0 - 0.3 * clamp(fall, 0.0, 1.0));
  float base = dir.w * smoothstep(0.0, 36.0, along);
  return base * vec2(
    exp(-phi2 / (CORE_SIGMA * CORE_SIGMA) - fall),
    exp(-phi2 / (scatterSigma * scatterSigma) - fall));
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

out vec4 outColor;

void main() {
  vec2 p = vec2(gl_FragCoord.x, uBacking.y - gl_FragCoord.y) * (uCss / uBacking);
  vec3 bg = background(p);

  vec3 light = vec3(0.0);
  // Each haze layer drifts round a closed circle of its own phase, so it repeats exactly.
  vec2 nearDrift = vec2(cos(uHazeNear), sin(uHazeNear)) * 0.65;
  vec2 farDrift = vec2(cos(uHazeFar), sin(uHazeFar)) * 0.65;
  float stage = max(uStage, 120.0);

  // Blend smoothly between zone ceilings in log-luminance space. Each feather
  // runs inward from its zone's edge so the floor holds 0.0083 everywhere.
  float flyW = ramp(uFlyBottom - p.y, INSET, clamp(0.48 * stage, 106.0, 124.0));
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
  if (uHaze.r + uHaze.g + uHaze.b > 0.0 && ceilingFade > 0.0) {
    float depthWash = exp(-max(p.y - 0.58 * stage, 0.0) / (0.28 * stage))
      * smoothstep(0.0, 0.48 * stage, p.y);
    float fogNoise = 0.8 + 0.4 * fbm(p / 210.0 + nearDrift * 0.6, 2);
    light += uHaze * depthWash * fogNoise * 0.22 * ceilingFade;
  }

  // Battens hang from the truss ends. The gutter ones run on below the fly
  // space, so the room continues while the page scrolls; the rest hang in the
  // fly space and scroll away with it. All thin into the haze with depth.
  for (int i = 0; i < ${maxBattens}; i++) {
    if (i >= uBattenCount) break;
    vec4 pos = uBattenPos[i];
    vec3 color = uBattenColor[i];
    if (lum(color) <= 0.0) continue;
    float reach = BATTEN_REACH * max(pos.w, 0.35);
    float dx = p.x - pos.x;
    if (abs(dx) > reach || p.y < pos.y - 2.0 || p.y > pos.z + 2.0) continue;
    vec2 info = uBattenInfo[i];
    float ends = smoothstep(pos.y - 1.0, pos.y + 5.0, p.y)
      * (1.0 - smoothstep(pos.z - 6.0, pos.z + 1.0, p.y));
    // Brightest at the top of the wall, falling off as it runs down.
    float glow = 0.18 + 0.82 * exp(-p.y / (0.5 * uCss.y));
    float fog = 1.0 - exp(-1.65 * info.x);
    float atten = mix(1.0, 0.2, fog);
    // A dark batten stays dark: the haze it fades toward only lends to a lit one.
    float lit = smoothstep(0.0, 0.01, lum(color));
    vec3 battenShow = mix(color, uHaze * 0.6 * lit, fog * 0.45) * atten;
    float hung = mix(ceilingFade, 1.0, info.y);
    light += battenShow * battenProfile(dx, pos.w) * ends * glow * hung;
  }
  // Hero beams run the whole height of the viewport. Behind the content column
  // they carry on as a floor tint, so they read as passing behind the content.
  // Across the open zone's feather they ease between full strength and that
  // tint with the cube of the zone's own ramp: a full-strength beam meeting the
  // log-space ceiling feather would clamp into a hard step at the column edge.
  float hazeLight = 0.0;
  vec3 beamLight = vec3(0.0);
  vec3 poolLight = vec3(0.0);
  for (int i = 0; i < ${maxHeads}; i++) {
    if (i >= uHeadCount) break;
    vec4 pos = uHeadPos[i];
    vec4 dir = uHeadDir[i];
    if (dir.w <= 0.0) continue;
    vec3 beamColor = uRowBeam[int(pos.w)];
    vec2 beam = heroBeam(p, pos, dir);
    vec2 toHead = p - pos.xy;
    float lampR = 3.0 * pos.z + 2.0;
    // The lamp hangs from the truss, so it scrolls away with the fly space.
    float lamp = dir.w * exp(-dot(toHead, toHead) / (lampR * lampR)) * ceilingFade;
    beamLight += beamColor * (beam.x * 0.7 + lamp * 0.8);
    hazeLight += beam.y;
    // A wide, soft cone of the same beam, only where the wordmark can take it.
    float along = dot(toHead, dir.xy);
    if (wordmarkW > 0.0 && along > 0.0) {
      float poolPhi = abs(toHead.x * dir.y - toHead.y * dir.x) / (along + 28.0);
      poolLight += beamColor * dir.w * smoothstep(0.0, 36.0, along)
        * exp(-(poolPhi * poolPhi) / (POOL_SIGMA * POOL_SIGMA) - along * dir.z);
    }
  }
  float beamAllow = mix(BEAM_FLOOR_SHARE, 1.0, openW * openW * openW);
  // The crisp cores and the lamps stay out of the wordmark zone, where its higher
  // ceiling would let a converged apex of cores show as a spike. The wordmark
  // takes a wide soft cone of each beam instead: where they meet it stands in a
  // pool of the beams' color, and the pool is smooth, so the edge into the floor holds.
  light += beamLight * beamAllow * (1.0 - smoothstep(0.0, 0.1, wordmarkW));
  light += poolLight * WORDMARK_POOL * wordmarkW * wordmarkW;
  hazeLight *= beamAllow;

  // Lenses hang in the fly space, so they fade out with it, and thin into the
  // haze with depth the way the strips do.
  if (uLensCount > 0 && p.y < uLensReachY && ceilingFade > 0.0) {
    for (int i = 0; i < ${maxLenses}; i++) {
      if (i >= uLensCount) break;
      vec4 pos = uLensPos[i];
      vec3 color = uLensColor[i];
      float strength = lum(color);
      if (strength <= 0.0) continue;
      vec2 d = p - pos.xy;
      float reach = 40.0 * pos.z + 12.0;
      if (abs(d.x) > reach || d.y < -reach || d.y > 2.2 * reach) continue;
      vec3 shape = lensShape(d, pos.z);
      float fog = 1.0 - exp(-1.65 * pos.w);
      float atten = mix(1.0, 0.2, fog);
      vec3 hazed = mix(color, uHaze * 0.6, fog * 0.45);
      float point = shape.x * 0.9 + shape.y * 0.34 + shape.z * 0.3;
      light += hazed * point * atten * ceilingFade;
      hazeLight += shape.y * 0.7 * min(strength / ${ledPeak.toFixed(3)}, 1.0);
    }
  }

  // Haze shows only where light falls on it, in two layers: a larger, slower
  // near layer and a finer, slower-still far one.
  if (hazeLight > 1e-4 && uHaze.r + uHaze.g + uHaze.b > 0.0) {
    float nearNoise = fbm(p / 300.0 + nearDrift, 2);
    float farNoise = fbm(p / 110.0 + farDrift, 3);
    float haze = 0.35 + 1.3 * (0.55 * nearNoise + 0.45 * farNoise);
    light += uHaze * hazeLight * haze * 0.18;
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

  // Soft-clamp the added light, never the concrete background, so hue holds
  // and the floor never goes darker than --color-bg.
  float lightCeiling = max(ceiling - lum(bg), 0.0);
  outColor = vec4(encode(bg + softClamp(light, lightCeiling)), 1.0);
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
  "uBacking",
  "uCss",
  "uBody",
  "uFlyBottom",
  "uStage",
  "uVanish",
  "uColumn",
  "uWordmark",
  "uStripe",
  "uBg",
  "uBgDeep",
  "uCeil",
  "uRowCount",
  "uRowTruss",
  "uRowStrip",
  "uStructure",
  "uBackWall",
  "uHaze",
  "uFloorHaze",
  "uFloorBattens",
  "uGutterBattenCount",
  "uBattenCount",
  "uBattenPos",
  "uBattenInfo",
  "uBattenColor",
  "uHeadCount",
  "uHeadPos",
  "uHeadDir",
  "uRowBeam",
  "uLensCount",
  "uLensPos",
  "uLensColor",
  "uLensReachY",
  "uHazeNear",
  "uHazeFar",
] as const;

type BakeUniformName = (typeof bakeUniformNames)[number];
type LightUniformName = (typeof lightUniformNames)[number];

type Resources = {
  bakeProgram: WebGLProgram;
  bakeUniforms: Record<BakeUniformName, WebGLUniformLocation | null>;
  lightProgram: WebGLProgram;
  lightUniforms: Record<LightUniformName, WebGLUniformLocation | null>;
  fbo: WebGLFramebuffer;
  maskTexture: WebGLTexture;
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
  const bakeProgram = linkProgram(gl, vertex, bakeFragmentSource);
  const lightProgram = linkProgram(gl, vertex, lightFragmentSource);
  gl.deleteShader(vertex);
  const fbo = gl.createFramebuffer();
  const maskTexture = gl.createTexture();
  if (!bakeProgram || !lightProgram || !fbo || !maskTexture) {
    if (bakeProgram) gl.deleteProgram(bakeProgram);
    if (lightProgram) gl.deleteProgram(lightProgram);
    if (fbo) gl.deleteFramebuffer(fbo);
    if (maskTexture) gl.deleteTexture(maskTexture);
    return null;
  }

  gl.bindTexture(gl.TEXTURE_2D, maskTexture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindTexture(gl.TEXTURE_2D, null);

  const bakeUniforms = Object.fromEntries(
    bakeUniformNames.map((name) => [name, gl.getUniformLocation(bakeProgram, name)]),
  ) as Resources["bakeUniforms"];
  const lightUniforms = Object.fromEntries(
    lightUniformNames.map((name) => [name, gl.getUniformLocation(lightProgram, name)]),
  ) as Resources["lightUniforms"];

  return { bakeProgram, bakeUniforms, lightProgram, lightUniforms, fbo, maskTexture };
}

function rgbTuple({ r, g, b }: LinearRgb): [number, number, number] {
  return [r, g, b];
}

function scaled(color: Oklch, level: number, peak = Infinity): [number, number, number] {
  const { r, g, b } = clampToCeiling(nonNegativeLinear(color), peak);
  return [r * level, g * level, b * level];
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

  const bg = scaled(themeTokens.bg, 1);
  const bgDeep = scaled(themeTokens["bg-deep"], 1);
  const headPosData = new Float32Array(maxHeads * 4);
  const headDirData = new Float32Array(maxHeads * 4);
  const rowBeamData = new Float32Array(maxHeroRows * 3);
  const lensPosData = new Float32Array(maxLenses * 4);
  const lensColorData = new Float32Array(maxLenses * 3);
  const battenPosData = new Float32Array(maxBattens * 4);
  const battenInfoData = new Float32Array(maxBattens * 2);
  const battenColorData = new Float32Array(maxBattens * 3);
  const rowData = new Float32Array(maxRows * 4);
  const spineData = new Float32Array(maxSpines * 4);
  const rowChordData = new Float32Array(maxRows);
  const stripData = new Float32Array(maxRows * 4);
  const rowTrussData = new Float32Array(maxRows * 3);
  const rowStripData = new Float32Array(maxRows * 3);
  const degToRad = Math.PI / 180;

  let lastBake: BakeKey | null = null;
  let maskSize = { width: 0, height: 0 };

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
      // Each hero head's position, direction and falloff, once per frame instead of per pixel.
      const heads = room.heads.slice(0, maxHeads);
      headPosData.fill(0);
      headDirData.fill(0);
      heads.forEach((placed, i) => {
        const head = state.heads[placed.row * headsPerRow + placed.index];
        // The program only says how far the beam has gathered; the room says where the wordmark is.
        const pan =
          convergedPan(head?.pan ?? 0, head?.converge ?? 0, placed, room.vanish) * degToRad;
        const tilt = (head?.tilt ?? 0) * degToRad;
        // The throw runs to the bottom of the viewport; a head tilted toward the
        // listener foreshortens it, so its beam thins a little faster.
        const throwPx = Math.max(viewport.height - placed.y, 240);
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
      });
      rowBeamData.fill(0);
      for (let row = 0; row < maxHeroRows; row += 1) {
        const colors = (state.rows[row] ?? frontRow).colors;
        rowBeamData.set(scaled(colors.beams, 1, washPeak), row * 3);
      }

      // Each lens's light: its row's lens color at the LED peak, at its chase level.
      const lenses = room.lenses.slice(0, maxLenses);
      lensPosData.fill(0);
      lensColorData.fill(0);
      let lensReachY = 0;
      lenses.forEach((placed, i) => {
        const row = state.rows[placed.row] ?? frontRow;
        const level = (row.lenses[placed.index] ?? 0) * row.level * master;
        lensPosData.set([placed.x, placed.y, placed.scale, placed.depth], i * 4);
        lensColorData.set(scaled(row.colors.lenses, level, ledPeak), i * 3);
        // The shader drops a lens past 2.2 × its reach (40 × scale + 12) below it.
        lensReachY = Math.max(lensReachY, placed.y + 2.2 * (40 * placed.scale + 12));
      });

      // Each batten's light: its row's batten color at the LED peak, at the
      // row's chase level. The gutter ones also spill onto the floor, so they
      // set the calibrated gutter tint: the average of what each one adds.
      const battens = room.battens.slice(0, maxBattens);
      battenPosData.fill(0);
      battenInfoData.fill(0);
      battenColorData.fill(0);
      const gutterSpill = { r: 0, g: 0, b: 0 };
      let gutterBattenCount = 0;
      battens.forEach((placed, i) => {
        const row = state.rows[placed.row] ?? frontRow;
        const level = row.batten * row.level * master;
        battenPosData.set([placed.x, placed.top, placed.bottom, placed.scale], i * 4);
        battenInfoData.set([placed.depth, placed.inGutter ? 1 : 0], i * 2);
        battenColorData.set(scaled(row.colors.battens, level, ledPeak), i * 3);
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

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(lightProgram);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, maskTexture);
      gl.uniform1i(uniforms.uMask, 0);

      gl.uniform2f(uniforms.uBacking, canvas.width, canvas.height);
      gl.uniform2f(uniforms.uCss, viewport.width, viewport.height);
      gl.uniform2f(uniforms.uBody, zones.body.top, zones.body.height);
      gl.uniform1f(uniforms.uFlyBottom, zones.flyBottom);
      gl.uniform1f(uniforms.uStage, zones.stageBottom);
      gl.uniform2f(uniforms.uVanish, room.vanish.x, room.vanish.y);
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
      gl.uniform3f(
        uniforms.uHaze,
        ...scaled(state.room.haze, state.haze.density * master, washPeak),
      );
      gl.uniform3f(
        uniforms.uFloorHaze,
        ...rgbTuple(
          scaleToLuminance(
            state.room.haze,
            floorLightBudget * state.haze.density * master,
          ),
        ),
      );
      gl.uniform3f(
        uniforms.uFloorBattens,
        gutterSpill.r / gutterShare,
        gutterSpill.g / gutterShare,
        gutterSpill.b / gutterShare,
      );
      gl.uniform1i(uniforms.uGutterBattenCount, gutterBattenCount);
      gl.uniform1i(uniforms.uBattenCount, battens.length);
      gl.uniform4fv(uniforms.uBattenPos, battenPosData);
      gl.uniform2fv(uniforms.uBattenInfo, battenInfoData);
      gl.uniform3fv(uniforms.uBattenColor, battenColorData);
      gl.uniform1i(uniforms.uHeadCount, heads.length);
      gl.uniform4fv(uniforms.uHeadPos, headPosData);
      gl.uniform4fv(uniforms.uHeadDir, headDirData);
      gl.uniform3fv(uniforms.uRowBeam, rowBeamData);
      gl.uniform1i(uniforms.uLensCount, lenses.length);
      gl.uniform4fv(uniforms.uLensPos, lensPosData);
      gl.uniform3fv(uniforms.uLensColor, lensColorData);
      gl.uniform1f(uniforms.uLensReachY, lensReachY);
      gl.uniform1f(uniforms.uHazeNear, state.haze.nearDrift * 2 * Math.PI);
      gl.uniform1f(uniforms.uHazeFar, state.haze.farDrift * 2 * Math.PI);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },

    restore() {
      resources = build(gl);
      lastBake = null;
      maskSize = { width: 0, height: 0 };
      return resources !== null;
    },

    dispose() {
      if (resources) {
        gl.deleteProgram(resources.bakeProgram);
        gl.deleteProgram(resources.lightProgram);
        gl.deleteFramebuffer(resources.fbo);
        gl.deleteTexture(resources.maskTexture);
      }
      resources = null;
      lastBake = null;
      maskSize = { width: 0, height: 0 };
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
