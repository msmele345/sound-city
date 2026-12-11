"use client";

import { useEffect, useState } from "react";

import { lookAt, pinnedEpochMs } from "./program";
import { StillRig } from "./still-rig";

/**
 * The rig layer: fixed behind the interface on For You, hidden from assistive
 * technology, and never in the way of a pointer or the keyboard.
 */
export function LightRig() {
  const [epochMs, setEpochMs] = useState<number | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the broadcast clock is read after hydration, so the server and the first paint stay the dark room
    setEpochMs(
      pinnedEpochMs(window.location.search, process.env.NODE_ENV) ?? Date.now(),
    );
  }, []);

  if (epochMs === null) return null;

  // A still holds the look it arrived on: switching looks without a crossfade
  // would be a cut.
  const look = lookAt(epochMs);

  return (
    <div
      aria-hidden
      data-rig="still"
      data-look={look.id}
      className="rig-arrive pointer-events-none fixed inset-0 z-0"
    >
      <StillRig look={look} />
    </div>
  );
}
