import { looks, type Look } from "./looks";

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
