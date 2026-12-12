"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { pinnedEpochMs, rigStateAt, type RigMode, type RigState } from "./program";
import { StillRig } from "./still-rig";
import { useLights } from "./use-lights";
import type { RigFrame, WebglRenderer } from "./webgl-renderer";
import { measureZones, zonesEqual } from "./zones";

/**
 * What draws the rig: nothing but the dark room while the renderer loads, then
 * WebGL, or the CSS still when WebGL cannot run.
 */
type Engine = "pending" | "webgl" | "still";

/** The show's master fade-up on arrival. */
const arriveMs = 2400;
/** The canvas is half resolution: backing pixels per CSS pixel, per device pixel. */
const renderScale = 0.5;

const easeOut = (t: number) => 1 - (1 - t) ** 3;

function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

function framesEqual(a: RigFrame, b: RigFrame) {
  return (
    a.state === b.state &&
    a.master === b.master &&
    a.scale === b.scale &&
    a.viewport.width === b.viewport.width &&
    a.viewport.height === b.viewport.height &&
    zonesEqual(a.zones, b.zones)
  );
}

/**
 * The rig layer: fixed behind the interface on For You, hidden from assistive
 * technology, and never in the way of a pointer or the keyboard.
 */
export function LightRig() {
  const [epochMs, setEpochMs] = useState<number | null>(null);
  const [engine, setEngine] = useState<Engine>("pending");
  // The canvas stays mounted, hidden, while the context is lost, so the
  // context can come back to it. It goes only when WebGL cannot run at all.
  const [hasCanvas, setHasCanvas] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const latest = useRef<{ state: RigState; mode: RigMode } | null>(null);
  const { on } = useLights();

  const mode: RigMode = on ? "show" : "house";
  const state = useMemo(
    () => (epochMs === null ? null : rigStateAt(epochMs, mode)),
    [epochMs, mode],
  );

  useEffect(() => {
    if (state) latest.current = { state, mode };
  }, [state, mode]);

  useEffect(() => {
    const capable = typeof WebGL2RenderingContext !== "undefined";
    /* eslint-disable react-hooks/set-state-in-effect -- the broadcast clock and the renderer's support are read after hydration, so the server and the first paint stay the dark room */
    setEpochMs(
      pinnedEpochMs(window.location.search, process.env.NODE_ENV) ?? Date.now(),
    );
    setHasCanvas(capable);
    setEngine(capable ? "pending" : "still");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!hasCanvas || !canvas) return;

    let cancelled = false;
    let renderer: WebglRenderer | null = null;
    let handle = 0;
    let lastDrawn: RigFrame | null = null;
    // The show fades up on its first frame and each time it returns from house lights.
    let fadingMode: RigMode | null = null;
    let fadeStartedAt = 0;

    const masterAt = (timestamp: number, mode: RigMode) => {
      if (mode === "house" || prefersReducedMotion()) {
        fadingMode = mode;
        return 1;
      }
      if (fadingMode !== "show") {
        fadingMode = "show";
        fadeStartedAt = timestamp;
      }
      return easeOut(Math.min(1, (timestamp - fadeStartedAt) / arriveMs));
    };

    const frame = (timestamp: number) => {
      handle = 0;
      const current = latest.current;
      if (renderer && current) {
        const { documentElement } = document;
        const viewport = {
          width: documentElement.clientWidth || window.innerWidth,
          height: documentElement.clientHeight || window.innerHeight,
        };
        const scale = renderScale * (window.devicePixelRatio || 1);
        const width = Math.max(1, Math.round(viewport.width * scale));
        const height = Math.max(1, Math.round(viewport.height * scale));
        // Resizing the backing store clears it, so it always draws again.
        const resized = canvas.width !== width || canvas.height !== height;
        if (resized) {
          canvas.width = width;
          canvas.height = height;
        }
        const next: RigFrame = {
          state: current.state,
          zones: measureZones(document, window.scrollY),
          master: masterAt(timestamp, current.mode),
          viewport,
          scale,
        };
        if (resized || !lastDrawn || !framesEqual(lastDrawn, next)) {
          renderer.draw(next);
          lastDrawn = next;
        }
      }
      handle = requestAnimationFrame(frame);
    };

    const stop = () => {
      cancelAnimationFrame(handle);
      handle = 0;
    };

    const onLost = (event: Event) => {
      // Without this the browser never restores the context.
      event.preventDefault();
      stop();
      setEngine("still");
    };

    const onRestored = () => {
      if (!renderer?.restore()) return;
      lastDrawn = null;
      handle = requestAnimationFrame(frame);
      setEngine("webgl");
    };

    const fallBack = () => {
      if (cancelled) return;
      setHasCanvas(false);
      setEngine("still");
    };

    import("./webgl-renderer").then(({ createWebglRenderer }) => {
      if (cancelled) return;
      renderer = createWebglRenderer(canvas);
      if (!renderer) return fallBack();
      canvas.addEventListener("webglcontextlost", onLost);
      canvas.addEventListener("webglcontextrestored", onRestored);
      handle = requestAnimationFrame(frame);
      setEngine("webgl");
    }, fallBack);

    return () => {
      cancelled = true;
      stop();
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      renderer?.dispose();
    };
  }, [hasCanvas]);

  if (epochMs === null || state === null) return null;

  // One layer element for the whole visit, so a Lights toggle never costs a new
  // GL context. Only the still arrives by remounting: keying its wrapper by
  // mode fades the show up as it did on arrival, while house lights appear at
  // once. On WebGL the master fade lives in the loop above.
  return (
    <div
      aria-hidden
      data-rig={engine}
      data-rig-mode={mode}
      data-look={state.look.id}
      className="pointer-events-none fixed inset-0 z-0"
    >
      {hasCanvas ? (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full"
          style={{ display: engine === "webgl" ? "block" : "none" }}
        />
      ) : null}
      {engine === "still" ? (
        <div
          key={mode}
          className={`${mode === "show" ? "rig-arrive " : ""}absolute inset-0`}
        >
          <StillRig state={state} />
        </div>
      ) : null}
    </div>
  );
}
