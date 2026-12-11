"use client";

import { useEffect, useState } from "react";

import { pinnedEpochMs, rigStateAt } from "./program";
import { StillRig } from "./still-rig";
import { useLights } from "./use-lights";

/**
 * The rig layer: fixed behind the interface on For You, hidden from assistive
 * technology, and never in the way of a pointer or the keyboard.
 */
export function LightRig() {
  const [epochMs, setEpochMs] = useState<number | null>(null);
  const { on } = useLights();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the broadcast clock is read after hydration, so the server and the first paint stay the dark room
    setEpochMs(
      pinnedEpochMs(window.location.search, process.env.NODE_ENV) ?? Date.now(),
    );
  }, []);

  if (epochMs === null) return null;

  // A still holds the look it arrived on: switching looks without a crossfade
  // would be a cut.
  const mode = on ? "show" : "house";
  const state = rigStateAt(epochMs, mode);

  // Only the show arrives. Keying by mode remounts the layer, so turning
  // Lights back on fades the show up as it did on arrival; house lights
  // appear at once.
  return (
    <div
      key={mode}
      aria-hidden
      data-rig="still"
      data-rig-mode={mode}
      data-look={state.look.id}
      className={`${mode === "show" ? "rig-arrive " : ""}pointer-events-none fixed inset-0 z-0`}
    >
      <StillRig state={state} />
    </div>
  );
}
