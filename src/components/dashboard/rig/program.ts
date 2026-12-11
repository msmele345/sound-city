import { houseFrameColor, looks, type Look } from "./looks";

/** Each look holds for 3 minutes; the four of them make a 12-minute cycle. */
const lookWindowMs = 180_000;
const cycleMs = lookWindowMs * looks.length;

/**
 * The broadcast program's look at a wall-clock time. A pure function of time,
 * so every listener sees the same look at the same moment.
 */
export function lookAt(epochMs: number): Look {
  const programMs = ((epochMs % cycleMs) + cycleMs) % cycleMs;
  return looks[Math.floor(programMs / lookWindowMs)]!;
}

/**
 * `?rig-at=<seconds>` pins program time for screenshots. Production builds
 * ignore it.
 */
export function pinnedEpochMs(
  search: string,
  nodeEnv: string | undefined,
): number | null {
  if (nodeEnv === "production") return null;
  const raw = new URLSearchParams(search).get("rig-at");
  if (!raw) return null;
  const seconds = Number(raw);
  if (!Number.isFinite(seconds) || seconds < 0) return null;
  return seconds * 1000;
}

/** House lights: the overhead frame stays dimly visible. */
const houseFrameIntensity = 0.15;

/** `show` is the full program; `house` is the parked, dim room. */
export type RigMode = "show" | "house";

export type RigState = {
  look: Look;
  colors: Look["colors"];
  frame: { intensity: number };
  bars: { intensity: number };
  beams: { intensity: number };
  haze: { density: number };
};

/**
 * What the rig shows at a wall-clock time. Pure: the same time and mode give
 * the same state. Levels run 0..1 and scale the look's own alphas.
 */
export function rigStateAt(epochMs: number, mode: RigMode): RigState {
  const look = lookAt(epochMs);
  const show: RigState = {
    look,
    colors: look.colors,
    frame: { intensity: 1 },
    bars: { intensity: 1 },
    beams: { intensity: 1 },
    haze: { density: 1 },
  };
  if (mode === "show") return show;
  return {
    ...show,
    colors: { ...look.colors, frame: houseFrameColor },
    frame: { intensity: houseFrameIntensity },
    bars: { intensity: 0 },
    beams: { intensity: 0 },
    haze: { density: 0 },
  };
}
