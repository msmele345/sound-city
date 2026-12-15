/**
 * Rig frame-time trace: records Chrome performance traces of the live show at
 * 1440×900 across a converge peak and a rolling dark change, reports
 * main-thread JS and GPU time per rig frame, then checks that a 375×812 phone
 * renders the rig at the top of the page, fits the first screen without
 * sideways scrolling, and draws no rig frames once the feed is on screen.
 * Local tooling, like `rig:ceilings`.
 *
 *   npm run rig:trace
 *   npm run rig:trace -- --url http://localhost:3000 --cpu-throttle 2 --out /tmp/rig-trace
 *
 * It runs Google Chrome on the machine's GPU. Against `next dev` the JS numbers
 * include development React, so they are an upper bound for production.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { chromium, type Browser, type Page } from "playwright";

import { rigPins } from "./rig-ceilings-plan";
import { percentile, sum, summarizeTrace, type TraceEvent } from "./rig-trace-plan";
import { serve, stopServers, waitFor, root } from "./server";

/** The spec's per-frame budgets at 1440×900 on an Apple M1–class machine. */
const budget = { gpuMs: 4, jsMs: 1 };
/** Outlasts the 2.4 s arrival fade and the masthead's rise. */
const settleMs = 3500;
const recordMs = 5000;

/** The desktop trace samples a converge peak and the middle of a rolling dark change. */
const convergePin = rigPins.find((pin) => pin.kind === "converge" && pin.look === "red-room")!;
const changePin = rigPins.find((pin) => pin.kind === "change" && pin.from === "red-room")!;
const traceMoments = [
  // Start before the peak so the recording covers the gather and the release.
  { name: "converge-peak", label: "converge peak", programSeconds: convergePin.seconds - 2 },
  // Start before mid-change so the recording spans the roll through the rows.
  { name: "rolling-dark-change", label: "rolling dark change", programSeconds: changePin.seconds - 2.5 },
] as const;

const categories = [
  "devtools.timeline",
  "disabled-by-default-devtools.timeline",
  "disabled-by-default-devtools.timeline.frame",
  "gpu",
  "toplevel",
];

const usage =
  "Usage: npm run rig:trace -- [--url <origin>] [--cpu-throttle <rate>] [--out <dir>]";

function parseArgs(argv: readonly string[]) {
  const flags: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 2) {
    const [flag, value] = [argv[i], argv[i + 1]];
    if (!["--url", "--cpu-throttle", "--out"].includes(flag) || value === undefined) {
      throw new Error(usage);
    }
    flags[flag] = value;
  }
  const throttle = Number(flags["--cpu-throttle"] ?? 1);
  if (!(throttle >= 1)) throw new Error(usage);
  return { url: flags["--url"] ?? null, throttle, out: flags["--out"] ?? null };
}

declare global {
  interface Window {
    __rig: {
      /** Starts the live broadcast clock at a program time, still moving with wall time. */
      setProgramSeconds(seconds: number): void;
      mark(): { frame: number };
      snapshot(
        fromFrame: number,
        toFrame: number,
      ): { frames: number; gpuMs: number[]; timer: boolean };
    };
  }
}

/**
 * Counts the rig's frames and, where Chrome exposes
 * EXT_disjoint_timer_query_webgl2, sums the GPU time of every draw in a frame
 * (the renderer draws a haze pass and a light pass each frame). Also lets the
 * trace start the live broadcast clock at a chosen program time without
 * pinning it, so the show still moves. The rig is the page's only WebGL user.
 */
function instrument() {
  const state = {
    timer: false,
    frame: 0,
    drawnFrames: new Set<number>(),
    frameGpuMs: new Map<number, number>(),
  };
  const realNow = Date.now.bind(Date);
  let clockOffset = 0;
  Date.now = () => realNow() + clockOffset;

  const requestFrame = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) =>
    requestFrame((timestamp) => {
      state.frame += 1;
      callback(timestamp);
    });

  const proto = WebGL2RenderingContext.prototype;
  const drawArrays = proto.drawArrays;
  const pending: { gl: WebGL2RenderingContext; query: WebGLQuery; frame: number }[] = [];
  proto.drawArrays = function (this: WebGL2RenderingContext, ...args) {
    const ext = this.getExtension("EXT_disjoint_timer_query_webgl2") as {
      TIME_ELAPSED_EXT: number;
      GPU_DISJOINT_EXT: number;
    } | null;
    state.timer = ext !== null;
    state.drawnFrames.add(state.frame);
    for (let i = pending.length - 1; i >= 0; i -= 1) {
      const { gl, query, frame } = pending[i]!;
      if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) continue;
      if (ext && !gl.getParameter(ext.GPU_DISJOINT_EXT)) {
        const ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
        state.frameGpuMs.set(frame, (state.frameGpuMs.get(frame) ?? 0) + ms);
      }
      gl.deleteQuery(query);
      pending.splice(i, 1);
    }
    if (!ext) return drawArrays.apply(this, args);
    const query = this.createQuery()!;
    this.beginQuery(ext.TIME_ELAPSED_EXT, query);
    drawArrays.apply(this, args);
    this.endQuery(ext.TIME_ELAPSED_EXT);
    pending.push({ gl: this, query, frame: state.frame });
  };

  window.__rig = {
    setProgramSeconds(seconds: number) {
      clockOffset = seconds * 1000 - realNow();
    },
    mark() {
      return { frame: state.frame };
    },
    snapshot(fromFrame: number, toFrame: number) {
      const frames = [...state.drawnFrames].filter((frame) => frame > fromFrame && frame <= toFrame);
      const gpuMs = [...state.frameGpuMs.entries()]
        .filter(([frame]) => frame > fromFrame && frame <= toFrame)
        .map(([, ms]) => ms);
      return { frames: frames.length, gpuMs, timer: state.timer };
    },
  };
}

async function gpuName(page: Page) {
  return page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    return gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "no WebGL2";
  });
}

/** Records `recordMs` of trace, returning the trace and the rig frames inside it. */
async function record(browser: Browser, page: Page, programSeconds?: number) {
  if (programSeconds !== undefined) {
    await page.evaluate((seconds) => window.__rig.setProgramSeconds(seconds), programSeconds);
  }
  const before = await page.evaluate(() => window.__rig.mark());
  await browser.startTracing(page, { categories });
  await page.waitForTimeout(recordMs);
  const trace = await browser.stopTracing();
  const after = await page.evaluate(() => window.__rig.mark());
  // Let Chrome retire the GPU timer queries issued by the last recorded frame.
  await page.waitForTimeout(250);
  const stats = await page.evaluate(
    ({ fromFrame, toFrame }) => window.__rig.snapshot(fromFrame, toFrame),
    { fromFrame: before.frame, toFrame: after.frame },
  );
  const parsed = JSON.parse(trace.toString("utf8")) as
    | { traceEvents: TraceEvent[] }
    | TraceEvent[];
  return {
    trace,
    events: Array.isArray(parsed) ? parsed : parsed.traceEvents,
    frames: stats.frames,
    gpuQueryMs: stats.gpuMs,
    timer: stats.timer,
  };
}

async function open(browser: Browser, origin: string, phone: boolean, throttle: number) {
  const context = await browser.newContext(
    phone
      ? { viewport: { width: 375, height: 812 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }
      : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
  );
  await context.addInitScript(instrument);
  const page = await context.newPage();
  if (throttle > 1) {
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
  }
  await page.goto(`${origin}/`, { waitUntil: "networkidle" });
  await page.waitForSelector('[data-rig="webgl"]', { state: "attached", timeout: 30_000 });
  await page.waitForTimeout(settleMs);
  return page;
}

const ms = (value: number) => `${value.toFixed(2)} ms`;

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const origin = options.url ?? serve(root, 3400);
  let failed = false;
  const report = (ok: boolean, line: string) => {
    if (!ok) failed = true;
    console.log(`${ok ? "PASS" : "FAIL"}  ${line}`);
  };
  if (options.out) mkdirSync(options.out, { recursive: true });
  const save = (name: string, trace: Buffer) => {
    if (options.out) writeFileSync(join(options.out, name), trace);
  };

  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--enable-gpu", "--ignore-gpu-blocklist", "--enable-webgl-draft-extensions"],
  });
  try {
    await waitFor(origin);

    const desktop = await open(browser, origin, false, options.throttle);
    console.log(`GPU: ${await gpuName(desktop)}; CPU throttle ${options.throttle}×\n`);
    for (const moment of traceMoments) {
      const live = await record(browser, desktop, moment.programSeconds);
      if (process.env.RIG_TRACE_DEBUG) {
        console.log(
          moment.label,
          [...live.gpuQueryMs].sort((a, b) => a - b).map((v) => v.toFixed(2)).join(" "),
        );
      }
      save(`desktop-1440-${moment.name}.json`, live.trace);
      const { animationFramesMs, gpuTasksMs } = summarizeTrace(live.events);
      const framesPerSecond = live.frames / (recordMs / 1000);
      console.log(
        `1440×900 ${moment.label}: ${live.frames} rig frames in ${recordMs / 1000} s (${framesPerSecond.toFixed(1)} fps), ` +
          `${animationFramesMs.length} animation frame callbacks`,
      );
      report(live.frames > 0, `1440×900 ${moment.label}: the rig draws the live show`);
      const jsP95 = percentile(animationFramesMs, 95);
      report(
        jsP95 <= budget.jsMs,
        `1440×900 ${moment.label} main-thread JS per animation frame: p50 ${ms(percentile(animationFramesMs, 50))}, ` +
          `p95 ${ms(jsP95)}, max ${ms(percentile(animationFramesMs, 100))} (budget ${ms(budget.jsMs)})`,
      );
      // Every GPU-process task in the window, charged to the rig's frames: an upper bound.
      const gpuPerFrame = live.frames > 0 ? sum(gpuTasksMs) / live.frames : 0;
      report(
        gpuPerFrame <= budget.gpuMs,
        `1440×900 ${moment.label} GPU process time per rig frame: ${ms(gpuPerFrame)} ` +
          `(all GPUTask time ÷ rig frames; budget ${ms(budget.gpuMs)})`,
      );
      if (live.timer && live.gpuQueryMs.length > 0) {
        const p95 = percentile(live.gpuQueryMs, 95);
        report(
          p95 <= budget.gpuMs,
          `1440×900 ${moment.label} GPU time per rig frame (timer queries, ${live.gpuQueryMs.length} samples): ` +
            `p50 ${ms(percentile(live.gpuQueryMs, 50))}, p95 ${ms(p95)} (budget ${ms(budget.gpuMs)})`,
        );
      } else {
        console.log("      GPU timer queries are not exposed by this Chrome; using the trace only.");
      }
    }
    await desktop.context().close();

    const phone = await open(browser, origin, true, options.throttle);
    const top = await record(browser, phone);
    save("phone-375-top.json", top.trace);
    report(top.frames > 0, `375×812 top of page: ${top.frames} rig frames in ${recordMs / 1000} s`);
    const layout = await phone.evaluate(() => {
      const nav = document.querySelector('nav[aria-label="Primary navigation"]');
      const heading = document.querySelector("main#content h2, main#content h1");
      const navBox = nav?.getBoundingClientRect();
      const headingBox = heading?.getBoundingClientRect();
      return {
        width: window.innerWidth,
        height: window.innerHeight,
        scrollWidth: document.documentElement.scrollWidth,
        navTop: navBox?.top ?? null,
        navBottom: navBox?.bottom ?? null,
        headingTop: headingBox?.top ?? null,
      };
    });
    report(
      layout.scrollWidth <= layout.width,
      `375×812 top of page: no horizontal scrolling (scroll width ${layout.scrollWidth}px, viewport ${layout.width}px)`,
    );
    report(
      layout.navTop !== null &&
        layout.navTop >= 0 &&
        layout.navBottom !== null &&
        layout.navBottom <= layout.height,
      `375×812 top of page: the nav is on the first screen (${Math.round(layout.navTop ?? -1)}–${Math.round(layout.navBottom ?? -1)}px)`,
    );
    report(
      layout.headingTop !== null && layout.headingTop >= 0 && layout.headingTop < layout.height,
      `375×812 top of page: the top of For You is on the first screen (${Math.round(layout.headingTop ?? -1)}px)`,
    );
    await phone.evaluate(() =>
      document.querySelector("main")!.scrollIntoView({ block: "start", behavior: "instant" }),
    );
    await phone.waitForTimeout(500);
    const stageOff = await phone.evaluate(() =>
      [...document.querySelectorAll('[data-rig-zone="open"], #dashboard')].every(
        (element) => element.getBoundingClientRect().bottom <= 0,
      ),
    );
    const feed = await record(browser, phone);
    save("phone-375-feed.json", feed.trace);
    const feedFrames = summarizeTrace(feed.events).animationFramesMs.length;
    report(stageOff, "375×812 scrolled: the fly space and the masthead are both off screen");
    report(
      feed.frames === 0,
      `375×812 feed on screen: ${feed.frames} rig frames, ${feedFrames} animation frame callbacks in ${
        recordMs / 1000
      } s`,
    );
    await phone.context().close();
  } finally {
    await browser.close();
    await stopServers();
  }
  process.exit(failed ? 1 : 0);
}

main().catch(async (error) => {
  console.error(error);
  await stopServers();
  process.exit(1);
});
