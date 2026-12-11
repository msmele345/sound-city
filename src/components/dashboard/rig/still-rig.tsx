"use client";

import { useEffect, useRef, type CSSProperties } from "react";

import { oklchCss } from "./color";
import type { RigState } from "./program";

/**
 * Geometry of the content column in `PublicShell` (`max-w-[78rem]`, `lg:px-12`).
 * The gutters are everything outside its content box.
 */
const columnMaxWidth = "78rem";
const columnPaddingLg = "3rem";
/** Soft edges fall inside the open zone, so the floor never sees light. */
const featherPx = 32;
/** Edge LED bars: one per 48px of gutter, at most four per side. */
const barPitchPx = 48;
/** Where a bar's core starts inside its 48px pitch. */
const barOffsetPx = 38;
const maxBars = 4;

/** A fan of six soft beams from one fixture, crossing the other fan in a V. */
function beamFan(state: RigState, x: string, from: number, step: number) {
  const beam = oklchCss(state.colors.beams, 0.32 * state.beams.intensity);
  const stops = Array.from({ length: 6 }, (_, i) => {
    const angle = i * step;
    return `transparent ${angle}deg, ${beam} ${angle + 1.5}deg, transparent ${angle + 3}deg`;
  });
  return `conic-gradient(from ${from}deg at ${x} 14%, ${stops.join(", ")}, transparent 360deg)`;
}

/** The overhead frame: stacked, edge-lit rectangles receding toward the back. */
const frameEdges = [
  { width: "44%", y: "16%" },
  { width: "34%", y: "30%" },
  { width: "26%", y: "42%" },
  { width: "20%", y: "52%" },
];

function flySpaceStyle(state: RigState): CSSProperties {
  const frame = oklchCss(state.colors.frame, 0.5 * state.frame.intensity);
  const edgeLayers = frameEdges.map(() => `linear-gradient(${frame}, ${frame})`);
  return {
    height: "var(--rig-fly-bottom, 0px)",
    maskImage: `linear-gradient(to bottom, #000 calc(100% - ${featherPx}px), transparent)`,
    backgroundImage: [
      ...edgeLayers,
      `radial-gradient(ellipse 30% 60% at 50% 30%, ${oklchCss(state.colors.frame, 0.08 * state.frame.intensity)}, transparent 70%)`,
      beamFan(state, "40%", 120, 9),
      beamFan(state, "60%", 192, 9),
      `radial-gradient(ellipse 90% 140% at 50% 0%, ${oklchCss(state.colors.haze, 0.3 * state.haze.density)}, transparent 75%)`,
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
  const halo = oklchCss(state.colors.bars, 0.12 * level);
  const toward = side === "left" ? "to right" : "to left";
  const coreStart = barOffsetPx;
  return {
    [side]: 0,
    width: `calc(max(0px, (100% - ${columnMaxWidth}) / 2) + ${columnPaddingLg})`,
    // Feather toward the column, and let the light fall off down the wall.
    maskImage: [
      `linear-gradient(${toward}, #000 calc(100% - ${columnPaddingLg}), transparent)`,
      "linear-gradient(to bottom, #000, rgb(0 0 0 / 0.35))",
    ].join(", "),
    maskComposite: "intersect",
    backgroundImage: [
      // Each bar is a soft core with a halo, never a hard on/off edge.
      `repeating-linear-gradient(${toward}, transparent 0 ${coreStart - 8}px, ${halo} ${coreStart - 3}px, ${core} ${coreStart}px ${coreStart + 2}px, ${halo} ${coreStart + 5}px, transparent ${barPitchPx}px)`,
      `linear-gradient(${toward}, ${oklchCss(state.colors.bars, 0.22 * level)}, transparent)`,
    ].join(", "),
    backgroundSize: `min(100%, ${barPitchPx * maxBars}px) 100%, 100% 100%`,
    backgroundPosition: `${side} 0, 0 0`,
    backgroundRepeat: "no-repeat",
  };
}

/**
 * The CSS still: the state's look at the state's levels, painted in the open
 * zones only (the fly space and the gutters), so nothing behind the content
 * column changes.
 */
export function StillRig({ state }: { state: RigState }) {
  const still = useRef<HTMLDivElement>(null);

  // The layer is fixed to the viewport. Clip its top band to whatever part of
  // the fly space is still on screen, so floor content slides over it unlit.
  useEffect(() => {
    const layer = still.current;
    const fly = document.querySelector('[data-rig-zone="open"]');
    if (!layer || !fly) return;
    const measure = () => {
      const bottom = Math.max(0, fly.getBoundingClientRect().bottom);
      layer.style.setProperty("--rig-fly-bottom", `${bottom}px`);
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
      <div className="absolute inset-x-0 top-0" style={flySpaceStyle(state)} />
      <div className="absolute inset-y-0 hidden lg:block" style={gutterStyle(state, "left")} />
      <div className="absolute inset-y-0 hidden lg:block" style={gutterStyle(state, "right")} />
    </div>
  );
}
