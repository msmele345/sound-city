/**
 * Captures before and after screenshots for a PR. See docs/screenshot-fixture.md.
 *
 *   npm run screenshots:pr -- admin-ux/11-catalog-relationship-pickers
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";

import { chromium, type Browser, type Locator, type Page } from "playwright";

import {
  blobBase,
  parseArgs,
  prTable,
  shotFile,
  touchShortfalls,
  viewports as defaultViewports,
  type Shot,
  type Side,
  type TouchTarget,
  type Viewport,
} from "./plan";
import { root, serve, stopServers, waitFor } from "./server";

const ports: Record<Side, number> = { before: 3100, after: 3200 };
const worktrees: string[] = [];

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
  const report: string[] = [];
  for (const viewport of widths) {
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

      if (viewport.touch) {
        const small = touchShortfalls(await touchTargets(page, region));
        report.push(
          small.length === 0
            ? `${side} ${shot.name}: every touch target is at least 44px`
            : `${side} ${shot.name}: under 44px: ${small.join(", ")}`,
        );
      }
    }
    await context.close();
  }
  return report;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const shotModule = (await import(`./shots/${options.key}.ts`)) as {
    shots: readonly Shot[];
    viewports?: readonly Viewport[];
  };
  const { shots } = shotModule;
  const widths = shotModule.viewports ?? defaultViewports;
  const out = resolve(root, options.out);

  const dirs: Record<Side, string> = {
    before: checkout(options.before),
    after: options.after === null ? root : checkout(options.after),
  };
  const origins = {
    before: serve(dirs.before, ports.before),
    after: serve(dirs.after, ports.after),
  };
  await Promise.all([waitFor(origins.before), waitFor(origins.after)]);

  // Use SwiftShader so headless Chromium on macOS does not punch a Y-flipped
  // Metal occlusion cutout into the WebGL rig behind the sticky nav bar.
  const browser = await chromium.launch({
    args: ["--use-gl=angle", "--use-angle=swiftshader"],
  });
  try {
    const report = [
      ...(await captureSide(browser, "before", origins.before, shots, out, widths)),
      ...(await captureSide(browser, "after", origins.after, shots, out, widths)),
    ];
    console.log(`Saved to ${options.out}\n\nTouch targets at 375×812 (phone emulation):`);
    for (const line of report) console.log(`  ${line}`);
    console.log("\nPR table:\n");
    console.log(
      prTable(
        shots,
        relative(root, out),
        blobBase(git("remote", "get-url", "origin"), git("branch", "--show-current")),
        widths,
      ),
    );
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
