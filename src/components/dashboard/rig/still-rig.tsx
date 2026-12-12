"use client";

import { useEffect, useRef, type CSSProperties } from "react";

import { renderHeadroom, themeTokens, zoneCeilings } from "./ceilings";
import {
  linearSrgbToOklch,
  oklchCss,
  oklchToLinearSrgb,
  relativeLuminance,
  softClampToCeiling,
  type LinearRgb,
} from "./color";
import type { Oklch } from "./looks";
import type { RigState } from "./program";

/**
 * Geometry of the content column in `PublicShell` (`max-w-[78rem]`, `lg:px-12`).
 * The gutters are everything outside its content box.
 */
const columnMaxWidth = "78rem";
const columnPaddingLg = "3rem";
/** Edge LED bars: one per 48px of gutter, at most four per side. */
const barPitchPx = 48;
/** Where a bar's core starts inside its 48px pitch (36px clear of the column). */
const barOffsetPx = 12;
const maxBars = 4;
/** Beams share a luminance peak so Cold's white stays balanced with red and violet. */
const beamWashPeak = 0.22;

function nonNegativeLinear(color: Oklch): LinearRgb {
  const { r, g, b } = oklchToLinearSrgb(color);
  return { r: Math.max(r, 0), g: Math.max(g, 0), b: Math.max(b, 0) };
}

const bgLinear = nonNegativeLinear(themeTokens.bg);
const bgLuminance = relativeLuminance(bgLinear);
const floorLightBudget = Math.max(0, zoneCeilings.floor * renderHeadroom - bgLuminance);

/**
 * Floor tint color for the CSS still in the look's haze hue, computed with
 * `softClampToCeiling` against the floor ceiling headroom so compositing it at
 * any alpha over `--color-bg` stays between `--color-bg` and the floor ceiling.
 */
export function floorTintColor(haze: Oklch, density: number): Oklch | null {
  if (density <= 0 || floorLightBudget <= 0) return null;
  const rgb = nonNegativeLinear(haze);
  const lum = relativeLuminance(rgb);
  if (lum <= 1e-9) return null;
  // Normalize haze luminance so dimmer hues (Cold's deep blue) tint the floor evenly,
  // then soft-clamp into the floor's light budget above --color-bg.
  const scale = (floorLightBudget * 2.2 * density) / lum;
  const light = softClampToCeiling(
    { r: rgb.r * scale, g: rgb.g * scale, b: rgb.b * scale },
    floorLightBudget,
  );
  return linearSrgbToOklch({
    r: bgLinear.r + light.r,
    g: bgLinear.g + light.g,
    b: bgLinear.b + light.b,
  });
}

/** A fan of six soft beams from one fixture, crossing the other fan in a V. */
function beamFan(state: RigState, x: string, from: number, step: number) {
  const balanced = linearSrgbToOklch(
    softClampToCeiling(nonNegativeLinear(state.colors.beams), beamWashPeak),
  );
  const beam = oklchCss(balanced, 0.3 * state.beams.intensity);
  const stops = Array.from({ length: 6 }, (_, i) => {
    const angle = i * step;
    return `transparent ${angle}deg, ${beam} ${angle + 1.5}deg, transparent ${angle + 3}deg`;
  });
  return `conic-gradient(from ${from}deg at ${x} 14%, ${stops.join(", ")}, transparent 360deg)`;
}

/** The overhead frame: stacked, edge-lit rectangles receding toward the back. */
const frameEdges = [
  { width: "44%", y: "16%" },
  { width: "34%", y: "28%" },
  { width: "26%", y: "39%" },
  { width: "20%", y: "48%" },
];

function flySpaceStyle(state: RigState): CSSProperties {
  const frame = oklchCss(state.colors.frame, 0.5 * state.frame.intensity);
  const edgeLayers = frameEdges.map(() => `linear-gradient(${frame}, ${frame})`);
  return {
    height: "var(--rig-fly-bottom, 0px)",
    maskImage:
      "linear-gradient(to bottom, #000 0%, #000 38%, rgb(0 0 0 / 0.4) 64%, rgb(0 0 0 / 0.11) 80%, rgb(0 0 0 / 0.02) 92%, transparent 100%)",
    backgroundImage: [
      ...edgeLayers,
      `radial-gradient(ellipse 30% 60% at 50% 28%, ${oklchCss(state.colors.frame, 0.08 * state.frame.intensity)}, transparent 70%)`,
      beamFan(state, "40%", 120, 9),
      beamFan(state, "60%", 192, 9),
      `radial-gradient(ellipse 90% 130% at 50% 0%, ${oklchCss(state.colors.haze, 0.28 * state.haze.density)}, transparent 72%)`,
    ].join(", "),
    backgroundSize: [
      ...frameEdges.map((edge) => `${edge.width} 2px`),
      "100% 100%",
      "100% 100%",
      "100% 100%",
      "100% 100%",
    ].join(", "),
    backgroundPosition: [
      ...frameEdges.map((edge) => `50% ${edge.y}`),
      "0 0",
      "0 0",
      "0 0",
      "0 0",
    ].join(", "),
    backgroundRepeat: "no-repeat",
  };
}

function gutterStyle(state: RigState, side: "left" | "right"): CSSProperties {
  const level = state.bars.intensity;
  const core = oklchCss(state.colors.bars, 0.6 * level);
  const halo = oklchCss(state.colors.bars, 0.1 * level);
  const toward = side === "left" ? "to right" : "to left";
  const coreStart = barOffsetPx;
  return {
    [side]: 0,
    width: `calc(max(0px, (100% - ${columnMaxWidth}) / 2) + ${columnPaddingLg})`,
    // Ease the bar halo softly into the floor tint across the side padding.
    maskImage: [
      `linear-gradient(${toward}, #000 calc(100% - ${columnPaddingLg}), rgb(0 0 0 / 0.35) calc(100% - 24px), rgb(0 0 0 / 0.08) calc(100% - 10px), transparent)`,
      "linear-gradient(to bottom, #000, rgb(0 0 0 / 0.35))",
    ].join(", "),
    maskComposite: "intersect",
    backgroundImage: [
      // Each bar is a soft core with a halo, never a hard on/off edge.
      `repeating-linear-gradient(${toward}, transparent 0 ${coreStart - 8}px, ${halo} ${coreStart - 3}px, ${core} ${coreStart}px ${coreStart + 2}px, ${halo} ${coreStart + 5}px, transparent ${barPitchPx}px)`,
      `linear-gradient(${toward}, ${oklchCss(state.colors.bars, 0.18 * level)}, transparent)`,
    ].join(", "),
    backgroundSize: `min(100%, ${barPitchPx * maxBars}px) 100%, 100% 100%`,
    backgroundPosition: `${side} 0, 0 0`,
    backgroundRepeat: "no-repeat",
  };
}

function floorTopStyle(tint: Oklch): CSSProperties {
  return {
    backgroundImage: `linear-gradient(to bottom, ${oklchCss(tint, 1)} 0%, ${oklchCss(tint, 0.96)} calc(var(--rig-fly-y, 0px) + 32px), ${oklchCss(tint, 0.5)} calc(var(--rig-fly-y, 0px) + 170px), ${oklchCss(tint, 0.14)} calc(var(--rig-fly-y, 0px) + 340px), transparent calc(var(--rig-fly-y, 0px) + 520px))`,
  };
}

function floorSideStyle(tint: Oklch, side: "left" | "right"): CSSProperties {
  const toward = side === "left" ? "to right" : "to left";
  return {
    [side]: 0,
    width: `calc(max(0px, (100% - ${columnMaxWidth}) / 2) + ${columnPaddingLg} + 180px)`,
    maskImage: "linear-gradient(to bottom, #000, rgb(0 0 0 / 0.25))",
    backgroundImage: `linear-gradient(${toward}, ${oklchCss(tint, 1)} calc(100% - 180px), ${oklchCss(tint, 0.45)} calc(100% - 90px), transparent)`,
  };
}

/**
 * The CSS still: the state's look at the state's levels, painting open zones
 * and a clamped floor tint in the look's haze color that stays at or under the
 * floor ceiling.
 */
export function StillRig({ state }: { state: RigState }) {
  const still = useRef<HTMLDivElement>(null);
  const tint = floorTintColor(state.colors.haze, state.haze.density);

  // The layer is fixed to the viewport. Clip the bright fly space to whatever
  // part is still on screen, and anchor the floor falloff to its bottom edge.
  useEffect(() => {
    const layer = still.current;
    const fly = document.querySelector('[data-rig-zone="open"]');
    if (!layer || !fly) return;
    const measure = () => {
      const y = fly.getBoundingClientRect().bottom;
      layer.style.setProperty("--rig-fly-y", `${y}px`);
      layer.style.setProperty("--rig-fly-bottom", `${Math.max(0, y)}px`);
    };
    measure();
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, []);

  return (
    <div ref={still} className="absolute inset-0">
      {tint ? (
        <>
          <div className="absolute inset-0" style={floorTopStyle(tint)} />
          <div className="absolute inset-y-0 hidden lg:block" style={floorSideStyle(tint, "left")} />
          <div className="absolute inset-y-0 hidden lg:block" style={floorSideStyle(tint, "right")} />
        </>
      ) : null}
      <div className="absolute inset-x-0 top-0" style={flySpaceStyle(state)} />
      <div className="absolute inset-y-0 hidden lg:block" style={gutterStyle(state, "left")} />
      <div className="absolute inset-y-0 hidden lg:block" style={gutterStyle(state, "right")} />
    </div>
  );
}
