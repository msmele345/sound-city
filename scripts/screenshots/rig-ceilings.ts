/**
 * Pixel ceiling check for the rig: pins every look at mid-hold and every pair
 * of consecutive looks at the midpoint of their rolling dark change, hides the
 * interface without changing layout, and checks that the brightest pixel in
 * every zone is at or under that zone's ceiling. Local tooling, like
 * `screenshots:pr`.
 *
 *   npm run rig:ceilings
 *   npm run rig:ceilings -- --url http://localhost:3000 --renderer webgl --out /tmp/rig
 *   npm run rig:ceilings -- --url http://localhost:3000 --only converge
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { chromium, type Page } from "playwright";

import {
  brightest,
  checkRegions,
  decodePng,
  edgeScanlines,
  floorMinLuminance,
  floorTopBand,
  maxEdgeLuminanceStep,
  maxLuminanceStep,
  medianLuminance,
  rigPins,
  type EdgeKind,
  type ZoneRects,
} from "./rig-ceilings-plan";
import { root, serve, stopServers, waitFor } from "./server";

type Renderer = "webgl" | "still";

const viewports = [
  { label: "1440×900", width: 1440, height: 900, touch: false },
  { label: "1024×768", width: 1024, height: 768, touch: false },
  { label: "375×812", width: 375, height: 812, touch: true },
] as const;

const positions = ["top", "feed"] as const;

const pinLabelWidth = Math.max(...rigPins.map((pin) => pin.label.length));

/** Outlasts the 2.4 s arrival fade and the masthead's rise. */
const settleMs = 3000;

const usage =
  "Usage: npm run rig:ceilings -- [--url <origin>] [--renderer webgl|still|both] [--only <text in a pin label>] [--out <dir>]";

function parseArgs(argv: readonly string[]) {
  const flags: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 2) {
    const [flag, value] = [argv[i], argv[i + 1]];
    if (!["--url", "--renderer", "--out", "--only"].includes(flag) || value === undefined) {
      throw new Error(usage);
    }
    flags[flag] = value;
  }
  const renderer = flags["--renderer"] ?? "both";
  if (!["webgl", "still", "both"].includes(renderer)) throw new Error(usage);
  return {
    url: flags["--url"] ?? null,
    renderers: (renderer === "both" ? ["webgl", "still"] : [renderer]) as Renderer[],
    out: flags["--out"] ?? null,
    only: flags["--only"]?.toLowerCase() ?? null,
  };
}

/** The zone rects, measured the way the renderer measures them. */
function measure(page: Page) {
  return page.evaluate((): ZoneRects => {
    const box = (element: Element | null) => {
      if (!element) return null;
      const { left, top, right, bottom } = element.getBoundingClientRect();
      return { left, top, right, bottom };
    };
    const column = document.querySelector("[data-rig-column]")!;
    const style = getComputedStyle(column);
    const outer = box(column)!;
    return {
      viewport: { width: innerWidth, height: innerHeight },
      column: {
        left: outer.left + parseFloat(style.paddingLeft),
        top: outer.top + parseFloat(style.paddingTop),
        right: outer.right - parseFloat(style.paddingRight),
        bottom: outer.bottom - parseFloat(style.paddingBottom),
      },
      flyBottom: box(document.querySelector('[data-rig-zone="open"]'))!.bottom,
      wordmark: box(document.querySelector('[data-rig-zone="wordmark"]')),
      stripe: box(document.querySelector('[data-rig-zone="stripe"]')),
    };
  });
}

/** Lets the renderer draw the frame for the current scroll position. */
const frames = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((done) => {
        let left = 4;
        const tick = () => (--left === 0 ? done() : requestAnimationFrame(tick));
        requestAnimationFrame(tick);
      }),
  );

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const origin = options.url ?? serve(root, 3300);
  await waitFor(origin);
  if (options.out) mkdirSync(options.out, { recursive: true });

  const browser = await chromium.launch();
  const failures: string[] = [];
  const pins = rigPins.filter((pin) => !options.only || pin.label.toLowerCase().includes(options.only));
  if (pins.length === 0) throw new Error(`No pin label contains "${options.only}".`);
  try {
    for (const renderer of options.renderers) {
      for (const viewport of viewports) {
        const context = await browser.newContext({
          viewport: { width: viewport.width, height: viewport.height },
          deviceScaleFactor: 1,
          isMobile: viewport.touch,
          hasTouch: viewport.touch,
        });
        // tsx keeps function names with a `__name` helper that page.evaluate
        // callbacks carry into the page, where it does not exist.
        await context.addInitScript({ content: "window.__name = (fn) => fn;" });
        if (renderer === "still") {
          await context.addInitScript(() => {
            Object.defineProperty(window, "WebGL2RenderingContext", { value: undefined });
          });
        }
        const page = await context.newPage();
        page.setDefaultTimeout(60_000);
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));

        for (const pin of pins) {
          await page.goto(`${origin}/?rig-at=${pin.seconds}`);
          await page.waitForSelector(`[data-rig="${renderer}"]`, { state: "attached" });
          await page.waitForLoadState("networkidle");
          await page.addStyleTag({
            content:
              "[data-rig-column] { visibility: hidden !important; } nextjs-portal { display: none !important; }",
          });
          await page.waitForTimeout(settleMs);

          for (const position of positions) {
            await page.evaluate((where) => {
              const main = document.querySelector("main")!;
              window.scrollTo(0, where === "top" ? 0 : main.getBoundingClientRect().top + scrollY - 120);
            }, position);
            await frames(page);
            const zones = await measure(page);
            const png = await page.screenshot();
            const image = decodePng(png);
            const name = `${renderer}-${viewport.width}-${pin.seconds}-${position}`;
            if (options.out) writeFileSync(join(options.out, `${name}.png`), png);

            const record = (pass: boolean, label: string, detail: string) => {
              const line = `${pass ? "PASS" : "FAIL"}  ${renderer.padEnd(5)}  ${viewport.label.padEnd(8)}  ${pin.label.padEnd(pinLabelWidth)}  ${position.padEnd(4)}  ${label.padEnd(14)}  ${detail}`;
              console.log(line);
              if (!pass) failures.push(line);
            };

            for (const region of checkRegions(zones)) {
              const peak = brightest(image, region);
              record(
                peak.luminance <= region.ceiling,
                region.zone,
                `max ${peak.luminance.toFixed(5)} at (${peak.x}, ${peak.y})  ceiling ${region.ceiling.toFixed(5)}`,
              );
            }

            const band = floorTopBand(zones);
            if (band) {
              const median = medianLuminance(image, band);
              record(
                median >= floorMinLuminance,
                "floor-lo",
                `med ${median.toFixed(5)}  min ${floorMinLuminance.toFixed(5)}`,
              );
            }

            const worstByEdge = new Map<EdgeKind, { diff: number; x: number; y: number }>();
            for (const scanline of edgeScanlines(zones)) {
              const step = maxLuminanceStep(image, scanline);
              const current = worstByEdge.get(scanline.edge);
              if (!current || step.diff > current.diff) worstByEdge.set(scanline.edge, step);
            }
            for (const [edge, worst] of worstByEdge) {
              record(
                worst.diff <= maxEdgeLuminanceStep,
                edge,
                `step ${worst.diff.toFixed(5)} at (${worst.x}, ${worst.y})  max ${maxEdgeLuminanceStep.toFixed(5)}`,
              );
            }
          }
        }
        if (errors.length) failures.push(`page errors (${renderer} ${viewport.label}): ${errors.join("; ")}`);
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }

  if (failures.length) {
    console.error(`\n${failures.length} failed:\n${failures.join("\n")}`);
    process.exitCode = 1;
  } else {
    console.log("\nEvery ceiling, floor tint, and edge check passed.");
  }
}

process.on("SIGINT", () => {
  void stopServers().finally(() => process.exit(130));
});

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(stopServers);
