/** Pure parts of the rig frame-time trace. See rig-trace.ts. */

export type TraceEvent = {
  name: string;
  ph: string;
  pid: number;
  tid: number;
  ts: number;
  dur?: number;
  args?: { name?: string };
};

/** Thread ids by name, from the trace's `thread_name` metadata. */
function threads(events: readonly TraceEvent[], name: string) {
  return new Set(
    events
      .filter((e) => e.ph === "M" && e.name === "thread_name" && e.args?.name === name)
      .map((e) => `${e.pid}:${e.tid}`),
  );
}

const durationsMs = (events: readonly TraceEvent[], name: string, on: Set<string>) =>
  events
    .filter((e) => e.ph === "X" && e.name === name && on.has(`${e.pid}:${e.tid}`))
    .map((e) => (e.dur ?? 0) / 1000);

/**
 * Main-thread JS per animation frame (`FireAnimationFrame` on the renderer main
 * thread: the rig's loop is the page's only `requestAnimationFrame` user) and
 * the GPU process's task time (`GPUTask` on its main thread, the DevTools GPU
 * track).
 */
export function summarizeTrace(events: readonly TraceEvent[]) {
  return {
    animationFramesMs: durationsMs(events, "FireAnimationFrame", threads(events, "CrRendererMain")),
    gpuTasksMs: durationsMs(events, "GPUTask", threads(events, "CrGpuMain")),
  };
}

/** Nearest-rank percentile, `p` from 0 to 100. Zero for an empty list. */
export function percentile(values: readonly number[], p: number) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]!;
}

export const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
