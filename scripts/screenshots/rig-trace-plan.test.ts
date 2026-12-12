import { percentile, summarizeTrace, type TraceEvent } from "./rig-trace-plan";

const meta = (pid: number, tid: number, name: string): TraceEvent => ({
  name: "thread_name",
  ph: "M",
  pid,
  tid,
  ts: 0,
  args: { name },
});

const task = (pid: number, tid: number, name: string, durUs: number): TraceEvent => ({
  name,
  ph: "X",
  pid,
  tid,
  ts: 0,
  dur: durUs,
});

describe("summarizeTrace", () => {
  it("reads animation frames on the page's main thread and tasks on the GPU main thread", () => {
    const events = [
      meta(1, 10, "CrRendererMain"),
      meta(2, 20, "CrGpuMain"),
      meta(1, 11, "Compositor"),
      task(1, 10, "FireAnimationFrame", 400),
      task(1, 10, "FireAnimationFrame", 600),
      task(1, 11, "FireAnimationFrame", 9_000),
      task(2, 20, "GPUTask", 1_500),
      task(1, 10, "GPUTask", 9_000),
    ];

    expect(summarizeTrace(events)).toEqual({
      animationFramesMs: [0.4, 0.6],
      gpuTasksMs: [1.5],
    });
  });
});

describe("percentile", () => {
  it("takes the nearest rank, and zero for no samples", () => {
    expect(percentile([5, 1, 4, 2, 3], 50)).toBe(3);
    expect(percentile([5, 1, 4, 2, 3], 95)).toBe(5);
    expect(percentile([], 95)).toBe(0);
  });
});
