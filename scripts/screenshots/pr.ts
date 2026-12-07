/**
 * Captures before and after screenshots for a PR. See docs/screenshot-fixture.md.
 *
 *   npm run screenshots:pr -- admin-ux/11-catalog-relationship-pickers
 */
import { spawn, execFileSync, type ChildProcess } from "node:child_process";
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
  viewports,
  type Shot,
  type Side,
  type TouchTarget,
} from "./plan";

const root = resolve(import.meta.dirname, "../..");
const ports: Record<Side, number> = { before: 3100, after: 3200 };
const servers: ChildProcess[] = [];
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

/**
 * Starts `next dev` on the screenshot fixture. Turbopack refuses a symlinked
 * node_modules, so a borrowed checkout runs on webpack.
 */
function serve(dir: string, port: number) {
  const args = ["dev", "--port", String(port)];
  if (dir !== root) args.push("--webpack");
  const server = spawn(join(root, "node_modules/.bin/next"), args, {
    cwd: dir,
    detached: true,
    stdio: "ignore",
    env: {
      ...process.env,
      DATABASE_URL: "",
      ADMIN_SECRET: "",
      SOUND_CITY_SCREENSHOT_FIXTURE: "1",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  });
  servers.push(server);
  return `http://localhost:${port}`;
}

async function waitFor(url: string) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    try {
      await fetch(url);
      return;
    } catch {
      await new Promise((done) => setTimeout(done, 500));
    }
  }
  throw new Error(`No server answered at ${url} within 2 minutes.`);
}

/** Stops the dev servers, waits for them to exit, then removes the borrowed checkouts. */
async function cleanUp() {
  await Promise.all(
    servers.splice(0).map(async (server) => {
      if (!server.pid || server.exitCode !== null) return;
      const exited = new Promise((done) => server.once("exit", done));
      process.kill(-server.pid, "SIGTERM");
      const timeout = new Promise((done) => setTimeout(done, 10_000).unref());
      if ((await Promise.race([exited.then(() => true), timeout])) !== true) {
        process.kill(-server.pid, "SIGKILL");
      }
    }),
  );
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
 * Captures the region from a full-page render, so a sticky header stays at the
 * top of the page instead of covering the region it was scrolled over.
 */
async function screenshot(page: Page, region: Locator | undefined, path: string) {
  if (!region) return page.screenshot({ path });
  const box = await region.boundingBox();
  if (!box) throw new Error(`The region for ${path} is not visible.`);
  const scroll = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
  return page.screenshot({
    path,
    fullPage: true,
    clip: { x: box.x + scroll.x, y: box.y + scroll.y, width: box.width, height: box.height },
  });
}

async function captureSide(browser: Browser, side: Side, origin: string, shots: readonly Shot[], out: string) {
  const report: string[] = [];
  for (const viewport of viewports) {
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
  const { shots } = (await import(`./shots/${options.key}.ts`)) as { shots: readonly Shot[] };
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

  const browser = await chromium.launch();
  try {
    const report = [
      ...(await captureSide(browser, "before", origins.before, shots, out)),
      ...(await captureSide(browser, "after", origins.after, shots, out)),
    ];
    console.log(`Saved to ${options.out}\n\nTouch targets at 375×812 (phone emulation):`);
    for (const line of report) console.log(`  ${line}`);
    console.log("\nPR table:\n");
    console.log(prTable(shots, relative(root, out), blobBase(git("remote", "get-url", "origin"), git("branch", "--show-current"))));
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
