"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import type { LookId } from "./looks";
import {
  mixWithHouse,
  pinnedEpochMs,
  playOffsetMs,
  rigStateAt,
  type RigMode,
  type RigState,
} from "./program";
import { StillRig } from "./still-rig";
import { useLights, useReducedMotion } from "./use-lights";
import type { RigFrame, WebglRenderer } from "./webgl-renderer";
import { lgMinWidthPx, measureZones, zonesEqual, type RigZones } from "./zones";

/**
 * What draws the rig: nothing but the dark room while the renderer loads, then
 * WebGL, or the CSS still when WebGL cannot run.
 */
type Engine = "pending" | "webgl" | "still";

/** The show's master fade-up on arrival and when Lights comes back on. */
const arriveMs = 2400;
/** Lights off eases to house lights over 1 s, then stops the loop. */
const lightsOffMs = 1000;
/** The canvas is 0.4 × device resolution: backing pixels per CSS pixel, per device pixel. */
const renderScale = 0.4;
/** Below lg: backing pixels per CSS pixel, per device pixel; lower than the desktop's 0.4 × scale. */
const phoneRenderScale = 0.3;
/** Hard cap on the WebGL loop: at most 30 frames per second. */
const frameIntervalMs = 1000 / 30;

const easeOut = (t: number) => 1 - (1 - t) ** 3;

type Controls = { on: boolean; reducedMotion: boolean };

function modeFor({ on, reducedMotion }: Controls): RigMode {
  return !on ? "house" : reducedMotion ? "still" : "show";
}

type Transition = {
  kind: "arrive" | "to-house" | "to-show";
  durationMs: number;
  fromMaster: number;
  fromShowWeight: number;
  fromHouseWeight: number;
  startedAt: number | null;
  startedWallMs: number;
};

type DrawKey = {
  epochMs: number;
  mode: RigMode;
  master: number;
  showWeight: number;
  houseWeight: number;
  scale: number;
  viewport: { width: number; height: number };
  zones: RigZones;
};

function keysEqual(a: DrawKey, b: DrawKey) {
  return (
    a.epochMs === b.epochMs &&
    a.mode === b.mode &&
    a.master === b.master &&
    a.showWeight === b.showWeight &&
    a.houseWeight === b.houseWeight &&
    a.scale === b.scale &&
    a.viewport.width === b.viewport.width &&
    a.viewport.height === b.viewport.height &&
    zonesEqual(a.zones, b.zones)
  );
}

type Controller = {
  sync(next: Controls): void;
};

/**
 * The rig layer: fixed behind the interface on For You, hidden from assistive
 * technology, and never in the way of a pointer or the keyboard.
 */
export function LightRig() {
  const [clock, setClock] = useState<{
    pinned: number | null;
    /** `?rig-play=`, added to the wall clock so the show runs from that point. */
    offsetMs: number;
    mountEpochMs: number;
  } | null>(null);
  const [engine, setEngine] = useState<Engine>("pending");
  // The canvas stays mounted, hidden, while the context is lost, so the
  // context can come back to it. It goes only when WebGL cannot run at all.
  const [hasCanvas, setHasCanvas] = useState(false);
  const [liveLook, setLiveLook] = useState<LookId | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef<Controller | null>(null);
  const { on } = useLights();
  const reducedMotion = useReducedMotion();

  const mode = modeFor({ on, reducedMotion });
  const latest = useRef<Controls>({ on, reducedMotion });
  useEffect(() => {
    latest.current = { on, reducedMotion };
    controllerRef.current?.sync({ on, reducedMotion });
  }, [on, reducedMotion]);

  const clockRef = useRef(clock);
  useEffect(() => {
    clockRef.current = clock;
  }, [clock]);

  const stillState = useMemo<RigState | null>(
    () =>
      clock === null
        ? null
        : rigStateAt(clock.pinned ?? clock.mountEpochMs, on ? "still" : "house"),
    [clock, on],
  );

  useEffect(() => {
    const capable = typeof WebGL2RenderingContext !== "undefined";
    const pinned = pinnedEpochMs(window.location.search, process.env.NODE_ENV);
    const now = Date.now();
    const offsetMs =
      pinned === null
        ? playOffsetMs(window.location.search, process.env.NODE_ENV, now)
        : 0;
    const mountEpochMs = pinned ?? now + offsetMs;
    /* eslint-disable react-hooks/set-state-in-effect -- the broadcast clock and the renderer's support are read after hydration, so the server and the first paint stay the dark room */
    setClock({ pinned, offsetMs, mountEpochMs });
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
    let contextLost = false;
    let lastKey: DrawKey | null = null;
    let lastDrawnAt: number | null = null;
    let lastLook: LookId | null = null;
    let stageObserver: IntersectionObserver | null = null;
    let stageOnScreen = true;

    // Effective output weights for monotonic handoffs between transitions.
    let currentMaster = 0;
    let currentShowWeight = 1;
    let currentHouseWeight = 0;
    let transition: Transition | null = null;
    let active: Controls = latest.current;
    const mountEpoch = () =>
      clockRef.current?.pinned ?? clockRef.current?.mountEpochMs ?? Date.now();
    let stillEpochMs = mountEpoch();

    const currentEpoch = () => {
      const c = clockRef.current;
      if (c && c.pinned !== null) return c.pinned;
      return Date.now() + (c?.offsetMs ?? 0);
    };

    const isHidden = () => document.visibilityState === "hidden";

    // A renderer with a live context in a visible tab.
    const canDraw = () => renderer !== null && !contextLost && !isHidden();

    const viewportSize = () => {
      const { documentElement } = document;
      return {
        width: documentElement.clientWidth || window.innerWidth,
        height: documentElement.clientHeight || window.innerHeight,
      };
    };

    const isPhone = () => viewportSize().width < lgMinWidthPx;

    // Below lg the gutters are dark, so once the fly space and the large
    // masthead have both left the viewport nothing lit is showing.
    const offstage = () => isPhone() && !stageOnScreen;

    const needsLoop = () =>
      !contextLost &&
      !isHidden() &&
      !offstage() &&
      (modeFor(active) === "show" || transition !== null);

    const stop = () => {
      if (handle !== 0) {
        cancelAnimationFrame(handle);
        handle = 0;
      }
    };

    const reportLook = (lookId: LookId) => {
      if (lookId === lastLook) return;
      lastLook = lookId;
      setLiveLook(lookId);
    };

    const renderFrame = (
      epochMs: number,
      drawMode: RigMode,
      master: number,
      showWeight: number,
      houseWeight: number,
    ) => {
      if (!renderer) return;
      const viewport = viewportSize();
      const scale =
        (isPhone() ? phoneRenderScale : renderScale) * (window.devicePixelRatio || 1);
      const width = Math.max(1, Math.round(viewport.width * scale));
      const height = Math.max(1, Math.round(viewport.height * scale));
      // Resizing the backing store clears it, so it always draws again.
      const resized = canvas.width !== width || canvas.height !== height;
      if (resized) {
        canvas.width = width;
        canvas.height = height;
      }
      const zones = measureZones(document, window.scrollY);
      const key: DrawKey = {
        epochMs,
        mode: drawMode,
        master,
        showWeight,
        houseWeight,
        scale,
        viewport,
        zones,
      };
      if (!resized && lastKey && keysEqual(lastKey, key)) return;

      let state: RigState;
      if (drawMode === "still") {
        state = rigStateAt(epochMs, "still");
      } else if (showWeight <= 0 && houseWeight >= 1) {
        state = rigStateAt(epochMs, "house");
      } else if (showWeight >= 1 && houseWeight <= 0) {
        state = rigStateAt(epochMs, "show");
      } else {
        state = mixWithHouse(
          rigStateAt(epochMs, "show"),
          rigStateAt(epochMs, "house"),
          showWeight,
          houseWeight,
        );
      }

      const frame: RigFrame = { state, zones, master, viewport, scale };
      renderer.draw(frame);
      lastKey = key;
      reportLook(state.look.current);
    };

    // The frame the loop draws, given where the Lights easing has got to.
    const loopDrawMode = (): RigMode =>
      currentShowWeight === 0 && modeFor(active) === "house" ? "house" : "show";

    // On leaving the stage, or resizing while it is away: one frame of the page
    // as it lies now, so the frame left behind is the floor and never the lit
    // top of the page behind the feed.
    const drawOffstageFrame = () => {
      if (!canDraw()) return;
      if (modeFor(active) === "still") {
        renderFrame(stillEpochMs, "still", 1, 1, 0);
      } else {
        renderFrame(
          currentEpoch(),
          loopDrawMode(),
          currentMaster,
          currentShowWeight,
          currentHouseWeight,
        );
      }
    };

    const drawStatic = () => {
      if (!canDraw() || offstage()) return;
      const currentMode = modeFor(active);
      if (currentMode === "still") {
        renderFrame(stillEpochMs, "still", 1, 1, 0);
      } else if (currentMode === "house" && transition === null) {
        renderFrame(currentEpoch(), "house", 1, 0, 1);
      }
    };

    const schedule = () => {
      if (handle === 0 && needsLoop()) {
        handle = requestAnimationFrame(tick);
      }
    };

    const resumeOrDrawStatic = () => {
      if (needsLoop()) {
        schedule();
      } else {
        drawStatic();
      }
    };

    const startTransition = (
      kind: Transition["kind"],
      durationMs: number,
      fromMaster: number,
      fromShowWeight: number,
      fromHouseWeight: number,
    ) => {
      transition = {
        kind,
        durationMs,
        fromMaster,
        fromShowWeight,
        fromHouseWeight,
        startedAt: null,
        startedWallMs: Date.now(),
      };
      schedule();
    };

    const finishTransition = (kind: Transition["kind"]) => {
      const toHouse = kind === "to-house";
      currentMaster = 1;
      currentShowWeight = toHouse ? 0 : 1;
      currentHouseWeight = toHouse ? 1 : 0;
      transition = null;
    };

    const tick = (timestamp: number) => {
      handle = 0;
      if (!canDraw() || offstage()) return;

      if (lastDrawnAt !== null && timestamp - lastDrawnAt < frameIntervalMs) {
        schedule();
        return;
      }
      lastDrawnAt = timestamp;

      const epochMs = currentEpoch();
      let parkedNow = false;

      if (transition !== null) {
        if (transition.startedAt === null) transition.startedAt = timestamp;
        const progress = Math.min(
          1,
          Math.max(0, (timestamp - transition.startedAt) / transition.durationMs),
        );
        const eased = easeOut(progress);

        if (transition.kind === "arrive") {
          currentMaster =
            transition.fromMaster + (1 - transition.fromMaster) * eased;
          currentShowWeight = 1;
          currentHouseWeight = 0;
        } else {
          const targetShow = transition.kind === "to-house" ? 0 : 1;
          const targetHouse = transition.kind === "to-house" ? 1 : 0;
          currentMaster = 1;
          currentShowWeight =
            transition.fromShowWeight +
            (targetShow - transition.fromShowWeight) * eased;
          currentHouseWeight =
            transition.fromHouseWeight +
            (targetHouse - transition.fromHouseWeight) * eased;
        }

        if (progress >= 1) {
          parkedNow = transition.kind === "to-house";
          finishTransition(transition.kind);
        }
      }

      renderFrame(
        epochMs,
        loopDrawMode(),
        currentMaster,
        currentShowWeight,
        currentHouseWeight,
      );

      if (!parkedNow) schedule();
    };

    const sync = (next: Controls) => {
      const prev = active;
      const prevMode = modeFor(prev);
      const nextMode = modeFor(next);
      active = next;
      if (!renderer) return;

      // Reduce motion: one step in every direction, never an animation loop.
      if (next.reducedMotion) {
        stop();
        transition = null;
        currentMaster = 1;
        currentShowWeight = next.on ? 1 : 0;
        currentHouseWeight = next.on ? 0 : 1;
        if (nextMode === "still" && prevMode !== "still") {
          stillEpochMs = currentEpoch();
        }
        drawStatic();
        return;
      }

      // Leaving reduce motion: already lit if Lights is on, already parked if off.
      if (prev.reducedMotion) {
        transition = null;
        lastDrawnAt = null;
        currentMaster = 1;
        currentShowWeight = next.on ? 1 : 0;
        currentHouseWeight = next.on ? 0 : 1;
        if (nextMode === "show") {
          schedule();
        } else {
          stop();
          drawStatic();
        }
        return;
      }

      if (nextMode === prevMode) return;

      lastDrawnAt = null;
      // Fold any in-progress master fade into the linear weights so easing to
      // or from house lights stays strictly monotonic with no brightness surge.
      const effectiveShow = currentMaster * currentShowWeight;
      const effectiveHouse = currentMaster * currentHouseWeight;
      currentMaster = 1;
      currentShowWeight = effectiveShow;
      currentHouseWeight = effectiveHouse;

      if (nextMode === "house") {
        startTransition("to-house", lightsOffMs, 1, effectiveShow, effectiveHouse);
      } else {
        startTransition("to-show", arriveMs, 1, effectiveShow, effectiveHouse);
      }
    };

    // Back from a hidden tab or from off stage: nothing replays, the show is
    // simply wherever the broadcast clock says it is.
    const resume = () => {
      lastDrawnAt = null;
      if (
        transition !== null &&
        Date.now() - transition.startedWallMs >= transition.durationMs
      ) {
        finishTransition(transition.kind);
      }
      resumeOrDrawStatic();
    };

    const onVisibilityChange = () => {
      if (isHidden()) {
        stop();
        return;
      }
      if (!renderer || contextLost) return;
      resume();
    };

    const onLayoutChange = (event: Event) => {
      if (offstage()) {
        stop();
        if (event.type === "resize") drawOffstageFrame();
        return;
      }
      if (handle === 0 && canDraw()) resume();
    };

    const onLost = (event: Event) => {
      // Without this the browser never restores the context.
      event.preventDefault();
      contextLost = true;
      stop();
      setEngine("still");
    };

    const onRestored = () => {
      if (!renderer?.restore()) return;
      contextLost = false;
      lastKey = null;
      lastDrawnAt = null;
      resumeOrDrawStatic();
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
      controllerRef.current = { sync };
      active = latest.current;
      stillEpochMs = mountEpoch();

      if (typeof IntersectionObserver !== "undefined") {
        const onScreen = new Set<Element>();
        stageObserver = new IntersectionObserver((entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) onScreen.add(entry.target);
            else onScreen.delete(entry.target);
          }
          const wasOffstage = offstage();
          stageOnScreen = onScreen.size > 0;
          if (offstage()) {
            stop();
            if (!wasOffstage) drawOffstageFrame();
          } else if (wasOffstage && canDraw()) resume();
        });
        for (const target of document.querySelectorAll("[data-rig-stage]")) {
          stageObserver.observe(target);
        }
      }

      canvas.addEventListener("webglcontextlost", onLost);
      canvas.addEventListener("webglcontextrestored", onRestored);
      document.addEventListener("visibilitychange", onVisibilityChange);
      window.addEventListener("scroll", onLayoutChange, { passive: true });
      window.addEventListener("resize", onLayoutChange);

      const initialMode = modeFor(active);
      if (initialMode === "house") {
        // Lights stored off: render one parked frame and never start the loop.
        currentMaster = 1;
        currentShowWeight = 0;
        currentHouseWeight = 1;
        drawStatic();
      } else if (initialMode === "still") {
        // Reduce motion: one still frame at mount time, no animation loop.
        currentMaster = 1;
        currentShowWeight = 1;
        currentHouseWeight = 0;
        drawStatic();
      } else {
        // Arrival: rise monotonically from the dark room over 2.4 s.
        currentMaster = 0;
        currentShowWeight = 1;
        currentHouseWeight = 0;
        startTransition("arrive", arriveMs, 0, 1, 0);
      }
      setEngine("webgl");
    }, fallBack);

    return () => {
      cancelled = true;
      controllerRef.current = null;
      stop();
      stageObserver?.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("scroll", onLayoutChange);
      window.removeEventListener("resize", onLayoutChange);
      renderer?.dispose();
    };
  }, [hasCanvas]);

  if (clock === null || stillState === null) return null;

  const lookId = engine === "webgl" && liveLook ? liveLook : stillState.look.current;

  // One layer element for the whole visit, so a Lights toggle never costs a new
  // GL context. Only the still arrives by remounting: keying its wrapper by
  // mode fades the show up as it did on arrival, while house lights and reduced
  // motion stills appear at once. On WebGL the transitions live in the loop above.
  return (
    <div
      aria-hidden
      data-rig={engine}
      data-rig-mode={mode}
      data-look={lookId}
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
          <StillRig state={stillState} />
        </div>
      ) : null}
    </div>
  );
}
