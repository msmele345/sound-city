/**
 * Live cycle check: watches the rig's live broadcast show at 1440×900 with the
 * interface hidden, for one full 18-minute cycle by default, and checks every
 * sample for amber, the floor's brightest pixel against its ceiling, and
 * brightness reversals in each zone. Pinned checks (`rig:ceilings`) see 18
 * moments; this one sees everything in between. Local tooling, like
 * `rig:ceilings`.
 *
 *   npm run rig:cycle
 *   npm run rig:cycle -- --url http://localhost:3000 --seconds 120 --out /tmp/rig-cycle.csv
 *
 * It runs Google Chrome on the machine's GPU, on the live clock, so a full
 * cycle takes 18 minutes whatever time it starts.
 */
import { writeFileSync } from "node:fs";

import { chromium } from "playwright";

import { zoneCeilings } from "../../src/components/dashboard/rig/ceilings";
import { decodePng, lookWindowSeconds } from "./rig-ceilings-plan";
import {
  cycleVerdict,
  describeMoment,
  programMoment,
  readFrame,
  summarizeCycle,
  type CycleSample,
} from "./rig-cycle-plan";
import { hideInterface, measureZoneRects } from "./rig-page";
import { root, serve, stopServers, waitFor } from "./server";

/** One full cycle of six looks, plus one look change, so the wrap from Cold to Red room is seen too. */
const fullCycleSeconds = 6 * lookWindowSeconds + 15;
/** Outlasts the 2.4 s arrival fade and the masthead's rise. */
const settleMs = 3500;

const usage = "Usage: npm run rig:cycle -- [--url <origin>] [--seconds <n>] [--hz <n>] [--out <file.csv>]";

function parseArgs(argv: readonly string[]) {
  const flags: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 2) {
    const [flag, value] = [argv[i], argv[i + 1]];
    if (!["--url", "--seconds", "--hz", "--out"].includes(flag) || value === undefined) throw new Error(usage);
    flags[flag] = value;
  }
  const seconds = Number(flags["--seconds"] ?? fullCycleSeconds);
  const hz = Number(flags["--hz"] ?? 2);
  if (!(seconds > 0) || !(hz > 0 && hz <= 10)) throw new Error(usage);
  return { url: flags["--url"] ?? null, seconds, hz, out: flags["--out"] ?? null };
}

const percent = (share: number) => `${(share * 100).toFixed(1)}%`;

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const origin = options.url ?? serve(root, 3600);
  await waitFor(origin);
  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--enable-gpu", "--ignore-gpu-blocklist"],
  });
  let failed = true;
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${origin}/`, { waitUntil: "networkidle" });
    await page.waitForSelector('[data-rig="webgl"]', { state: "attached", timeout: 30_000 });
    await hideInterface(page);
    await page.waitForTimeout(settleMs);
    const zones = await measureZoneRects(page);

    console.log(`Sampling the live show at 1440×900, ${options.hz} Hz for ${options.seconds} s, from ${describeMoment(programMoment(Date.now()))}\n`);
    const samples: CycleSample[] = [];
    const start = Date.now();
    let next = start;
    while (Date.now() - start < options.seconds * 1000) {
      const wait = next - Date.now();
      if (wait > 0) await page.waitForTimeout(wait);
      next += 1000 / options.hz;
      const epochMs = Date.now();
      samples.push({ epochMs, reading: readFrame(decodePng(await page.screenshot()), zones) });
      if (samples.length % (60 * options.hz) === 0) {
        console.log(`  ${Math.round((epochMs - start) / 1000)} s, ${describeMoment(programMoment(epochMs))}`);
      }
    }

    if (options.out) {
      const rows = samples.map(({ epochMs, reading }) => {
        const at = programMoment(epochMs);
        return [epochMs, at.look, at.bar.toFixed(2), reading.mean.fly, reading.mean.gutter, reading.mean.floor, reading.floorPeak, reading.amberPixels].join(",");
      });
      writeFileSync(options.out, ["epoch_ms,look,bar,fly,gutter,floor,floor_peak,amber_px", ...rows].join("\n"));
    }

    const summary = summarizeCycle(samples);
    const { failures, warnings } = cycleVerdict(summary);
    if (errors.length) failures.push(`Page errors: ${errors.join(" | ")}`);
    if (summary.durationSeconds < 6 * lookWindowSeconds) {
      warnings.push(`Covered ${(summary.durationSeconds / 60).toFixed(1)} of 18 minutes: looks seen ${summary.looksSeen.join(", ")}`);
    }

    console.log(`\n${summary.samples} samples over ${(summary.durationSeconds / 60).toFixed(1)} min`);
    for (const [zone, { peak, maxChangePerSecond }] of Object.entries(summary.zones)) {
      console.log(`  ${zone.padEnd(6)} peak mean ${peak.toFixed(5)}, fastest change ${percent(maxChangePerSecond)} of peak per second`);
    }
    console.log(
      `  floor  brightest pixel ${summary.floorPeak.luminance.toFixed(5)} (ceiling ${zoneCeilings.floor.toFixed(5)}) at ${describeMoment(summary.floorPeak.at)}`,
    );
    console.log(`  amber  ${summary.amber.frames} frames with a pixel in the amber band\n`);
    for (const line of warnings) console.log(`WARN  ${line}`);
    for (const line of failures) console.log(`FAIL  ${line}`);
    failed = failures.length > 0;
    console.log(failed ? `\n${failures.length} failed` : "\nNo amber, the floor stayed under its ceiling, and the floor never reversed.");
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
