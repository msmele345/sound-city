/**
 * Captures before and after screenshots for a PR. See docs/screenshot-fixture.md.
 *
 *   npm run screenshots:pr -- admin-ux/11-catalog-relationship-pickers
 */
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";

import { chromium, type Browser, type Locator, type Page } from "playwright";

import {
  beforeCacheKey,
  blobBase,
  parseArgs,
  prTable,
  publishedFiles,
  screenshotsBranch,
  shotFile,
  touchRegressions,
  touchShortfalls,
  verdictLines,
  viewports as defaultViewports,
  type Measure,
  type Shot,
  type TouchReport,
  type Side,
  type TouchTarget,
  type Viewport,
} from "./plan";
import { publish } from "./publish";
import { root, serve, stopServers, waitFor } from "./server";

const ports: Record<Side, number> = { before: 3100, after: 3200 };
const worktrees: string[] = [];
const cacheRoot = join(root, "node_modules/.cache/sound-city-shots");

function git(...args: string[]) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
}

/** A detached checkout of `ref` that borrows this checkout's node_modules. */
function checkout(ref: string) {
  const dir = mkdtempSync(join(tmpdir(), "sound-city-shots-"));
  git("worktree", "add", "--detach", dir, ref);
  worktrees.push(dir);
  symlinkSync(join(root, "node_modules"), join(dir, "node_modules"));
  return dir;
}

/** Stops the dev servers, waits for them to exit, then removes the borrowed checkouts. */
async function cleanUp() {
  await stopServers();
  for (const dir of worktrees.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
  git("worktree", "prune");
}

/** Sizes of the controls a finger presses, inside the captured region. */
async function touchTargets(page: Page, region: Locator | undefined) {
  const scope = region ?? page.locator("body");
  return scope.evaluate((element) =>
    [...element.querySelectorAll<HTMLElement>(
      "button, a[href], select, textarea, summary, input:not([type=hidden])",
    )]
      .filter((control) => control.getClientRects().length > 0)
      .map((control): TouchTarget => {
        // A chip's checkbox fills its label inside the border; the label is what a finger hits.
        const pressed =
          control.matches("input[type=checkbox], input[type=radio]")
            ? (control.closest("label") ?? control)
            : control;
        const box = pressed.getBoundingClientRect();
        const name =
          control.getAttribute("aria-label") ??
          control.closest("label")?.textContent ??
          control.textContent ??
          control.tagName;
        return {
          label: name.trim().slice(0, 40) || control.tagName.toLowerCase(),
          width: Math.round(box.width),
          height: Math.round(box.height),
        };
      }),
  );
}

/**
 * Captures the region from a full-page render scrolled to the top, so a sticky
 * header stays at the top of the page instead of covering the region.
 */
async function screenshot(page: Page, region: Locator | undefined, path: string) {
  if (!region) return page.screenshot({ path });
  await page.evaluate(() => window.scrollTo(0, 0));
  const box = await region.boundingBox();
  if (!box) throw new Error(`The region for ${path} is not visible.`);
  return page.screenshot({ path, fullPage: true, clip: box });
}

async function captureSide(
  browser: Browser,
  side: Side,
  origin: string,
  shots: readonly Shot[],
  out: string,
  widths: readonly Viewport[],
) {
  const report: Record<string, string[]> = {};
  const overflows = new Map<string, number>();
  // Each width gets its own context, so the widths capture side by side.
  await Promise.all(
    widths.map(async (viewport) => {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        deviceScaleFactor: 1,
        isMobile: viewport.touch,
        hasTouch: viewport.touch,
      });
      const page = await context.newPage();
      page.setDefaultTimeout(60_000);

      for (const shot of shots) {
        if (!(shot.sides ?? ["before", "after"]).includes(side)) continue;
        await page.goto(origin + shot.path);
        // Hide the Next.js dev badge on refs that predate next.config.ts hiding it.
        await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
        const region = await shot.capture(page);
        const file = shotFile(out, side, shot.name, viewport);
        mkdirSync(dirname(file), { recursive: true });
        await screenshot(page, region, file);
        overflows.set(
          file,
          await page.evaluate(() =>
            Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
          ),
        );
        if (viewport.touch) {
          report[shot.name] = touchShortfalls(await touchTargets(page, region));
        }
      }
      await context.close();
    }),
  );
  return { report, overflows };
}

/** Share of pixels that differ between two PNGs, compared in the browser so no image library is needed. */
async function changedShare(page: Page, beforeFile: string, afterFile: string) {
  const urls = [beforeFile, afterFile].map(
    (file) => `data:image/png;base64,${readFileSync(file).toString("base64")}`,
  );
  return page.evaluate(async ([a, b]) => {
    const images = await Promise.all(
      [a, b].map(
        (src) =>
          new Promise<HTMLImageElement>((done, fail) => {
            const image = new Image();
            image.onload = () => done(image);
            image.onerror = fail;
            image.src = src;
          }),
      ),
    );
    const width = Math.max(...images.map((image) => image.width));
    const height = Math.max(...images.map((image) => image.height));
    const [pa, pb] = images.map((image) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      return context.getImageData(0, 0, width, height).data;
    });
    let changed = 0;
    for (let i = 0; i < pa.length; i += 4) {
      if (
        Math.abs(pa[i] - pb[i]) > 16 ||
        Math.abs(pa[i + 1] - pb[i + 1]) > 16 ||
        Math.abs(pa[i + 2] - pb[i + 2]) > 16 ||
        Math.abs(pa[i + 3] - pb[i + 3]) > 16
      ) {
        changed += 1;
      }
    }
    return changed / (width * height);
  }, urls);
}

/**
 * One small image of every state: a row per state, a before and after pair per
 * width. Reading it costs one image instead of one per capture.
 */
async function contactSheet(
  page: Page,
  shots: readonly Shot[],
  out: string,
  widths: readonly Viewport[],
  file: string,
) {
  const cell = (path: string) =>
    existsSync(path)
      ? `<img src="data:image/png;base64,${readFileSync(path).toString("base64")}">`
      : `<div class="none">none</div>`;
  const rows = shots
    .map(
      (shot) =>
        `<tr><th>${shot.name}</th>${widths
          .map(
            (viewport) =>
              `<td>${cell(shotFile(out, "before", shot.name, viewport))}</td>` +
              `<td>${cell(shotFile(out, "after", shot.name, viewport))}</td>`,
          )
          .join("")}</tr>`,
    )
    .join("");
  const head = widths
    .map((viewport) => `<th>before ${viewport.tag}</th><th>after ${viewport.tag}</th>`)
    .join("");
  await page.setViewportSize({ width: 1500, height: 800 });
  await page.setContent(`<style>
    body { margin: 0; font: 12px sans-serif; background: #fff; }
    table { border-collapse: collapse; }
    th, td { border: 1px solid #ccc; padding: 2px; vertical-align: top; }
    th { text-align: left; }
    img { display: block; max-width: ${Math.floor(1300 / (widths.length * 2))}px; max-height: 360px; }
    .none { color: #999; }
  </style><table><tr><th></th>${head}</tr>${rows}</table>`);
  mkdirSync(dirname(file), { recursive: true });
  await page.screenshot({ path: file, fullPage: true });
}

/** The current capture code: the shot list and the shared screenshot modules. */
function captureSources(key: string) {
  const dir = join(root, "scripts/screenshots");
  const shared = readdirSync(dir)
    .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
    .sort()
    .map((name) => readFileSync(join(dir, name), "utf8"));
  return [readFileSync(join(dir, "shots", `${key}.ts`), "utf8"), ...shared];
}

async function main() {
  const started = Date.now();
  const options = parseArgs(process.argv.slice(2));
  const shotModule = (await import(`./shots/${options.key}.ts`)) as {
    shots: readonly Shot[];
    viewports?: readonly Viewport[];
  };
  const { shots } = shotModule;
  const widths = shotModule.viewports ?? defaultViewports;
  const out = resolve(root, options.out);
  const beforeOut = join(out, "before");

  const beforeSha = git("rev-parse", options.before);
  const cacheDir = join(cacheRoot, beforeCacheKey(beforeSha, captureSources(options.key)));
  const cached = options.cache && existsSync(join(cacheDir, "report.json"));

  const origins: Partial<Record<Side, string>> = {
    after:
      options.afterUrl ??
      serve(options.after === null ? root : checkout(options.after), ports.after),
  };
  if (!cached) origins.before = serve(checkout(beforeSha), ports.before);
  await Promise.all(Object.values(origins).map((origin) => waitFor(origin)));

  // Use SwiftShader so headless Chromium on macOS does not punch a Y-flipped
  // Metal occlusion cutout into the WebGL rig behind the sticky nav bar.
  const browser = await chromium.launch({
    args: ["--use-gl=angle", "--use-angle=swiftshader"],
  });
  try {
    let beforeReport: TouchReport;
    rmSync(beforeOut, { recursive: true, force: true });
    if (cached) {
      cpSync(join(cacheDir, "before"), beforeOut, { recursive: true });
      beforeReport = JSON.parse(readFileSync(join(cacheDir, "report.json"), "utf8")) as TouchReport;
    } else {
      beforeReport = (await captureSide(browser, "before", origins.before!, shots, out, widths))
        .report;
      rmSync(cacheDir, { recursive: true, force: true });
      mkdirSync(cacheDir, { recursive: true });
      if (existsSync(beforeOut)) cpSync(beforeOut, join(cacheDir, "before"), { recursive: true });
      writeFileSync(join(cacheDir, "report.json"), JSON.stringify(beforeReport));
    }
    rmSync(join(out, "after"), { recursive: true, force: true });
    const after = await captureSide(browser, "after", origins.after!, shots, out, widths);

    const page = await browser.newPage();
    const measures: Measure[] = [];
    for (const viewport of widths) {
      for (const shot of shots) {
        if (!(shot.sides ?? ["before", "after"]).includes("after")) continue;
        const afterFile = shotFile(out, "after", shot.name, viewport);
        const beforeFile = shotFile(out, "before", shot.name, viewport);
        measures.push({
          name: shot.name,
          tag: viewport.tag,
          changed: existsSync(beforeFile) ? await changedShare(page, beforeFile, afterFile) : null,
          overflow: after.overflows.get(afterFile) ?? 0,
        });
      }
    }
    const sheet = join(cacheRoot, "sheets", `${options.key.replaceAll("/", "__")}.png`);
    await contactSheet(page, shots, out, widths, sheet);

    const seconds = Math.round((Date.now() - started) / 1000);
    console.log(
      `Saved to ${options.out} in ${seconds}s (before: ${
        cached ? `cached for ${beforeSha.slice(0, 7)}` : `captured at ${beforeSha.slice(0, 7)}`
      }; after: ${options.afterUrl ?? "fresh server"})`,
    );
    console.log("\nTouch targets at 375×812 (phone emulation), against before:");
    for (const line of touchRegressions(beforeReport, after.report)) console.log(`  ${line}`);
    console.log("\nVerdict (pixels changed against before, sideways scroll):");
    for (const line of verdictLines(measures)) console.log(line);
    console.log(`\nContact sheet, every state in one image: ${relative(root, sheet)}`);
    if (options.publish) {
      const commit = publish(root, options.key, publishedFiles(shots, options.key, out, widths));
      console.log(`\nPublished to the ${screenshotsBranch} branch at ${commit.slice(0, 7)}. PR table:\n`);
      console.log(
        prTable(shots, options.key, blobBase(git("remote", "get-url", "origin"), commit), widths),
      );
    } else {
      console.log(
        `\nRun again with --publish to push the captures to the ${screenshotsBranch} branch and print the PR table.`,
      );
    }
  } finally {
    await browser.close();
  }
}

process.on("SIGINT", () => {
  void cleanUp().finally(() => process.exit(130));
});

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(cleanUp);
