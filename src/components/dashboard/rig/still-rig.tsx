"use client";

import { useEffect, useRef, type CSSProperties } from "react";

import { floorLightBudget, themeTokens } from "./ceilings";
import {
  linearSrgbToOklch,
  nonNegativeLinear,
  oklchCss,
  scaleToLuminance,
  softClampToCeiling,
} from "./color";
import type { Oklch } from "./looks";
import type { RigState } from "./program";

/**
 * Geometry of the content column in `PublicShell` (`max-w-[78rem]`, `lg:px-12`).
 * The gutters are everything outside its content box.
 */
const columnMaxWidth = "78rem";
const columnPaddingLg = "3rem";
/** Gutter battens: one per 48px of gutter, at most four per side. */
const battenPitchPx = 48;
/** Where a batten's core starts inside its 48px pitch (36px clear of the column). */
const battenOffsetPx = 12;
const maxGutterBattensPerSide = 4;
/** Beams share a luminance peak so Cold's white stays balanced with red and violet. */
const beamWashPeak = 0.22;

const bgLinear = nonNegativeLinear(themeTokens.bg);

/**
 * Floor tint color for the CSS still in the look's haze hue, computed with
 * `softClampToCeiling` against the floor ceiling headroom so compositing it at
 * any alpha over `--color-bg` stays between `--color-bg` and the floor ceiling.
 */
export function floorTintColor(haze: Oklch, density: number): Oklch | null {
  if (density <= 0 || floorLightBudget <= 0) return null;
  const scaled = scaleToLuminance(haze, floorLightBudget * 2.2 * density);
  if (scaled.r === 0 && scaled.g === 0 && scaled.b === 0) return null;
  const light = softClampToCeiling(scaled, floorLightBudget);
  return linearSrgbToOklch({
    r: bgLinear.r + light.r,
    g: bgLinear.g + light.g,
    b: bgLinear.b + light.b,
  });
}

function average(values: readonly number[]) {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Each fan's beams sit `step` degrees apart; the second row's fans sit half a step off the front row's, between its beams. */
const beamStepDeg = 9;
const secondRowBeamOffsetDeg = beamStepDeg / 2;

/** A fan of six soft beams of `beamColor` from one fixture, crossing the other fan in a V. */
function beamFan(state: RigState, beamColor: Oklch, x: string, from: number, step: number) {
  const balanced = linearSrgbToOklch(
    softClampToCeiling(nonNegativeLinear(beamColor), beamWashPeak),
  );
  const beamLevel = average(state.heads.map((head) => head.intensity));
  const beam = oklchCss(balanced, 0.3 * beamLevel);
  const stops = Array.from({ length: 6 }, (_, i) => {
    const angle = i * step;
    return `transparent ${angle}deg, ${beam} ${angle + 1.5}deg, transparent ${angle + 3}deg`;
  });
  return `conic-gradient(from ${from}deg at ${x} 14%, ${stops.join(", ")}, transparent 360deg)`;
}

const flySpaceMask =
  "linear-gradient(to bottom, #000 0%, #000 38%, rgb(0 0 0 / 0.4) 64%, rgb(0 0 0 / 0.11) 80%, rgb(0 0 0 / 0.02) 92%, transparent 100%)";

function frontBeams(state: RigState): Oklch {
  return state.rows[0]?.colors.beams ?? state.room.haze;
}

/** The second hero row's beam color when it differs from the front row's: null when the rows match. */
function secondRowBeams(state: RigState): Oklch | null {
  const front = frontBeams(state);
  const second = state.rows[1]?.colors.beams;
  if (!second) return null;
  const same = second.l === front.l && second.c === front.c && second.h === front.h;
  return same ? null : second;
}

/** The second row's fans, in the fly space's own mask and height. Desktop only: phones draw the front row alone. */
function secondRowBeamsStyle(state: RigState, color: Oklch): CSSProperties {
  return {
    height: "var(--rig-fly-height, 0px)",
    maskImage: flySpaceMask,
    backgroundImage: [
      beamFan(state, color, "40%", 120 + secondRowBeamOffsetDeg, beamStepDeg),
      beamFan(state, color, "60%", 192 + secondRowBeamOffsetDeg, beamStepDeg),
    ].join(", "),
    backgroundSize: "100% 100%",
    backgroundPosition: "0 0",
    backgroundRepeat: "no-repeat",
  };
}

function flySpaceStyle(state: RigState): CSSProperties {
  const workLight = oklchCss(state.structure.color, 0.14 * state.structure.level);
  const backWall = oklchCss(state.room.backWall, 0.22 * state.room.backWallLevel);
  return {
    height: "var(--rig-fly-height, 0px)",
    maskImage: flySpaceMask,
    backgroundImage: [
      `radial-gradient(ellipse 42% 65% at 50% 82%, ${backWall}, transparent 72%)`,
      `radial-gradient(ellipse 36% 60% at 50% 24%, ${workLight}, transparent 72%)`,
      beamFan(state, frontBeams(state), "40%", 120, beamStepDeg),
      beamFan(state, frontBeams(state), "60%", 192, beamStepDeg),
      `radial-gradient(ellipse 90% 130% at 50% 0%, ${oklchCss(state.room.haze, 0.28 * state.haze.density)}, transparent 72%)`,
    ].join(", "),
    backgroundSize: "100% 100%",
    backgroundPosition: "0 0",
    backgroundRepeat: "no-repeat",
  };
}

function gutterStyle(state: RigState, side: "left" | "right"): CSSProperties {
  const battenColor = state.rows[0]?.colors.battens ?? state.room.haze;
  const level = average(state.rows.map((row) => row.batten * row.level));
  const core = oklchCss(battenColor, 0.6 * level);
  const halo = oklchCss(battenColor, 0.1 * level);
  const toward = side === "left" ? "to right" : "to left";
  const coreStart = battenOffsetPx;
  return {
    [side]: 0,
    width: `calc(max(0px, (100% - ${columnMaxWidth}) / 2) + ${columnPaddingLg})`,
    // Ease the batten halo softly into the floor tint across the side padding.
    maskImage: [
      `linear-gradient(${toward}, #000 calc(100% - ${columnPaddingLg}), rgb(0 0 0 / 0.35) calc(100% - 24px), rgb(0 0 0 / 0.08) calc(100% - 10px), transparent)`,
      "linear-gradient(to bottom, #000, rgb(0 0 0 / 0.35))",
    ].join(", "),
    maskComposite: "intersect",
    backgroundImage: [
      // Each batten is a soft core with a halo, never a hard on/off edge.
      `repeating-linear-gradient(${toward}, transparent 0 ${coreStart - 8}px, ${halo} ${coreStart - 3}px, ${core} ${coreStart}px ${coreStart + 2}px, ${halo} ${coreStart + 5}px, transparent ${battenPitchPx}px)`,
      `linear-gradient(${toward}, ${oklchCss(battenColor, 0.18 * level)}, transparent)`,
    ].join(", "),
    backgroundSize: `min(100%, ${battenPitchPx * maxGutterBattensPerSide}px) 100%, 100% 100%`,
    backgroundPosition: `${side} 0, 0 0`,
    backgroundRepeat: "no-repeat",
  };
}

function floorTopStyle(tint: Oklch): CSSProperties {
  return {
    backgroundImage: `linear-gradient(to bottom, ${oklchCss(tint, 1)} 0%, ${oklchCss(tint, 0.96)} calc(var(--rig-fly-bottom, 0px) + 32px), ${oklchCss(tint, 0.5)} calc(var(--rig-fly-bottom, 0px) + 170px), ${oklchCss(tint, 0.14)} calc(var(--rig-fly-bottom, 0px) + 340px), transparent calc(var(--rig-fly-bottom, 0px) + 520px))`,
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
  const tint = floorTintColor(state.room.haze, state.haze.density);
  const secondRow = secondRowBeams(state);

  // The layer is fixed to the viewport. Clip the bright fly space to whatever
  // part is still on screen, and anchor the floor falloff to its bottom edge.
  useEffect(() => {
    const layer = still.current;
    const fly = document.querySelector('[data-rig-zone="open"]');
    if (!layer || !fly) return;
    const measure = () => {
      const bottom = fly.getBoundingClientRect().bottom;
      layer.style.setProperty("--rig-fly-bottom", `${bottom}px`);
      layer.style.setProperty("--rig-fly-height", `${Math.max(0, bottom)}px`);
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
      {secondRow ? (
        <div className="absolute inset-x-0 top-0 hidden lg:block" style={secondRowBeamsStyle(state, secondRow)} />
      ) : null}
      <div className="absolute inset-y-0 hidden lg:block" style={gutterStyle(state, "left")} />
      <div className="absolute inset-y-0 hidden lg:block" style={gutterStyle(state, "right")} />
    </div>
  );
}
