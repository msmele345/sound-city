/**
 * Rig frame-time trace: records a Chrome performance trace of the live show and
 * reports main-thread JS and GPU time per rig frame at 1440×900, then checks
 * that a 375×812 phone renders the rig at the top of the page and draws no rig
 * frames once the feed is on screen. Local tooling, like `rig:ceilings`.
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

import { percentile, sum, summarizeTrace, type TraceEvent } from "./rig-trace-plan";
import { serve, stopServers, waitFor, root } from "./server";

/** The spec's per-frame budgets at 1440×900 on an Apple M1–class machine. */
const budget = { gpuMs: 4, jsMs: 1 };
/** Outlasts the 2.4 s arrival fade and the masthead's rise. */
const settleMs = 3500;
const recordMs = 5000;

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
    __rig: { draws: number; gpuMs: number[]; timer: boolean };
  }
}

/**
 * Counts the rig's draws and, where Chrome exposes EXT_disjoint_timer_query_webgl2,
 * times each one on the GPU. The rig is the page's only WebGL user.
 */
function instrument() {
  window.__rig = { draws: 0, gpuMs: [], timer: false };
  const proto = WebGL2RenderingContext.prototype;
  const drawArrays = proto.drawArrays;
  const pending: { gl: WebGL2RenderingContext; query: WebGLQuery }[] = [];
  proto.drawArrays = function (this: WebGL2RenderingContext, ...args) {
    const ext = this.getExtension("EXT_disjoint_timer_query_webgl2") as {
      TIME_ELAPSED_EXT: number;
      GPU_DISJOINT_EXT: number;
    } | null;
    window.__rig.draws += 1;
    window.__rig.timer = ext !== null;
    for (let i = pending.length - 1; i >= 0; i -= 1) {
      const { gl, query } = pending[i]!;
      if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) continue;
      if (ext && !gl.getParameter(ext.GPU_DISJOINT_EXT)) {
        window.__rig.gpuMs.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
      }
      gl.deleteQuery(query);
      pending.splice(i, 1);
    }
    if (!ext) return drawArrays.apply(this, args);
    const query = this.createQuery()!;
    this.beginQuery(ext.TIME_ELAPSED_EXT, query);
    drawArrays.apply(this, args);
    this.endQuery(ext.TIME_ELAPSED_EXT);
    pending.push({ gl: this, query });
  };
}

async function gpuName(page: Page) {
  return page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    return gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "no WebGL2";
  });
}

/** Records `recordMs` of trace, returning the trace and the rig draws inside it. */
async function record(browser: Browser, page: Page) {
  const before = await page.evaluate(() => ({ ...window.__rig, gpuMs: window.__rig.gpuMs.length }));
  await browser.startTracing(page, { categories });
  await page.waitForTimeout(recordMs);
  const trace = await browser.stopTracing();
  const after = await page.evaluate(() => window.__rig);
  const parsed = JSON.parse(trace.toString("utf8")) as
    | { traceEvents: TraceEvent[] }
    | TraceEvent[];
  return {
    trace,
    events: Array.isArray(parsed) ? parsed : parsed.traceEvents,
    draws: after.draws - before.draws,
    gpuQueryMs: after.gpuMs.slice(before.gpuMs),
    timer: after.timer,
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
    const live = await record(browser, desktop);
    save("desktop-1440.json", live.trace);
    const { animationFramesMs, gpuTasksMs } = summarizeTrace(live.events);
    const drawsPerSecond = live.draws / (recordMs / 1000);
    console.log(
      `1440×900: ${live.draws} rig frames in ${recordMs / 1000} s (${drawsPerSecond.toFixed(1)} fps), ` +
        `${animationFramesMs.length} animation frame callbacks`,
    );
    report(live.draws > 0, "1440×900: the rig draws the live show");
    const jsP95 = percentile(animationFramesMs, 95);
    report(
      jsP95 <= budget.jsMs,
      `1440×900 main-thread JS per animation frame: p50 ${ms(percentile(animationFramesMs, 50))}, ` +
        `p95 ${ms(jsP95)}, max ${ms(percentile(animationFramesMs, 100))} (budget ${ms(budget.jsMs)})`,
    );
    // Every GPU-process task in the window, charged to the rig's frames: an upper bound.
    const gpuPerFrame = live.draws > 0 ? sum(gpuTasksMs) / live.draws : 0;
    report(
      gpuPerFrame <= budget.gpuMs,
      `1440×900 GPU process time per rig frame: ${ms(gpuPerFrame)} ` +
        `(all GPUTask time ÷ rig frames; budget ${ms(budget.gpuMs)})`,
    );
    if (live.timer && live.gpuQueryMs.length > 0) {
      const p95 = percentile(live.gpuQueryMs, 95);
      report(
        p95 <= budget.gpuMs,
        `1440×900 GPU time per rig draw (timer queries, ${live.gpuQueryMs.length} samples): ` +
          `p50 ${ms(percentile(live.gpuQueryMs, 50))}, p95 ${ms(p95)} (budget ${ms(budget.gpuMs)})`,
      );
    } else {
      console.log("      GPU timer queries are not exposed by this Chrome; using the trace only.");
    }
    await desktop.context().close();

    const phone = await open(browser, origin, true, options.throttle);
    const top = await record(browser, phone);
    save("phone-375-top.json", top.trace);
    report(top.draws > 0, `375×812 top of page: ${top.draws} rig frames in ${recordMs / 1000} s`);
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
      feed.draws === 0,
      `375×812 feed on screen: ${feed.draws} rig frames, ${feedFrames} animation frame callbacks in ${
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
