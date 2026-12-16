/**
 * Gutter sweep: pins each look every quarter bar from bar 54 to bar 74 at
 * 1440×900 and 1024×768, with the interface hidden, and reads the gutters'
 * mean luminance. Bars 54 to 62 are one batten chase before the converge; over
 * bars 62 to 74 (the converge's gather and its peak) the gutter must stay
 * within 30% of the range it covered then, and never reverse by 10% of its
 * peak inside 1 s. Local tooling, like `rig:cycle`.
 *
 *   npm run rig:gutter
 *   npm run rig:gutter -- --url http://localhost:3000 --look red-room --out /tmp/gutter.csv
 *
 * It runs Google Chrome on the machine's GPU, as `rig:cycle` does.
 */
import { writeFileSync } from "node:fs";

import { chromium, type Browser } from "playwright";

import { looks, type LookId } from "../../src/components/dashboard/rig/looks";
import { decodePng } from "./rig-ceilings-plan";
import { readFrame } from "./rig-cycle-plan";
import {
  bandShare,
  checkFromBar,
  gutterPins,
  gutterVerdict,
  sweepFromBar,
  sweepToBar,
  type GutterPin,
  type GutterSeries,
} from "./rig-gutter-plan";
import { hideInterface, measureZoneRects } from "./rig-page";
import { root, serve, stopServers, waitFor } from "./server";

const viewports = [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
] as const;
/** Outlasts the 2.4 s arrival fade and the masthead's rise. */
const settleMs = 3000;
/** Pages captured at once. */
const lanes = 8;

const usage = "Usage: npm run rig:gutter -- [--url <origin>] [--look <look id>]... [--out <file.csv>]";

function parseArgs(argv: readonly string[]) {
  let url: string | null = null;
  let out: string | null = null;
  const only: LookId[] = [];
  for (let i = 0; i < argv.length; i += 2) {
    const [flag, value] = [argv[i], argv[i + 1]];
    if (value === undefined) throw new Error(usage);
    if (flag === "--url") url = value;
    else if (flag === "--out") out = value;
    else if (flag === "--look" && looks.some((look) => look.id === value)) only.push(value as LookId);
    else throw new Error(usage);
  }
  return { url, out, only: only.length ? only : undefined };
}

async function sweep(browser: Browser, origin: string, size: (typeof viewports)[number], pins: readonly GutterPin[]) {
  const readings = new Map<GutterPin, number>();
  const queue = [...pins];
  await Promise.all(
    Array.from({ length: lanes }, async () => {
      const context = await browser.newContext({ viewport: size, deviceScaleFactor: 1 });
      await context.addInitScript({ content: "window.__name = (fn) => fn;" });
      const page = await context.newPage();
      page.setDefaultTimeout(60_000);
      for (let pin = queue.shift(); pin; pin = queue.shift()) {
        await page.goto(`${origin}/?rig-at=${pin.seconds}`);
        await page.waitForSelector('[data-rig="webgl"]', { state: "attached" });
        await page.waitForLoadState("networkidle");
        await hideInterface(page);
        await page.waitForTimeout(settleMs);
        const zones = await measureZoneRects(page);
        readings.set(pin, readFrame(decodePng(await page.screenshot()), zones).mean.gutter);
      }
      await context.close();
    }),
  );
  return looks.flatMap(({ id }): GutterSeries[] => {
    const samples = pins.filter((pin) => pin.look === id).map((pin) => ({ bar: pin.bar, gutter: readings.get(pin)! }));
    return samples.length ? [{ look: id, width: size.width, samples }] : [];
  });
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const origin = options.url ?? serve(root, 3700);
  await waitFor(origin);
  const browser = await chromium.launch({ channel: "chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist"] });
  const failures: string[] = [];
  const rows: string[] = [];
  try {
    const pins = gutterPins(options.only);
    for (const size of viewports) {
      for (const series of await sweep(browser, origin, size, pins)) {
        const span = (from: number, to: number) => {
          const levels = series.samples.filter((s) => s.bar >= from && s.bar <= to).map((s) => s.gutter);
          return `${Math.min(...levels).toFixed(4)} to ${Math.max(...levels).toFixed(4)}`;
        };
        console.log(
          `${series.look.padEnd(12)} ${size.width}  bars ${sweepFromBar}-${checkFromBar} ${span(sweepFromBar, checkFromBar)}  bars ${checkFromBar}-${sweepToBar} ${span(checkFromBar, sweepToBar)}`,
        );
        for (const sample of series.samples) rows.push([series.look, size.width, sample.bar, sample.gutter.toFixed(6)].join(","));
        failures.push(...gutterVerdict(series));
      }
    }
    if (options.out) writeFileSync(options.out, ["look,width,bar,gutter", ...rows].join("\n"));
    for (const line of failures) console.log(`FAIL  ${line}`);
    console.log(failures.length ? `\n${failures.length} failed` : `\nThe gutters held within ${bandShare * 100}% of the chase before the converge and never reversed.`);
  } finally {
    await browser.close();
    await stopServers();
  }
  process.exit(failures.length ? 1 : 0);
}

main().catch(async (error) => {
  console.error(error);
  await stopServers();
  process.exit(1);
});
