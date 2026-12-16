/**
 * Rig behavior check: drives For You in a real browser at 1440×900, 1024×768
 * and 375×812 and checks what the rig promises a listener. It is never
 * announced or focusable, every control works through it while the live show
 * runs, and Lights off, a hidden tab, reduce motion and a missing WebGL2 each
 * do what the design contract says. Local tooling, like `rig:ceilings`.
 *
 *   npm run rig:behavior
 *   npm run rig:behavior -- --url http://localhost:3000 --only states
 *
 * It runs Google Chrome on the machine's GPU. It changes the fixture's saved
 * and attended state while it runs, and puts it back.
 */
import { chromium, type Browser, type Locator, type Page } from "playwright";

import { tabOrderProblems, type TabStop } from "./rig-behavior-plan";
import { root, serve, stopServers, waitFor } from "./server";

const viewports = [
  { label: "1440×900", width: 1440, height: 900, touch: false },
  { label: "1024×768", width: 1024, height: 768, touch: false },
  { label: "375×812", width: 375, height: 812, touch: true },
] as const;
type Viewport = (typeof viewports)[number];

const phases = ["a11y", "controls", "states"] as const;
type Phase = (typeof phases)[number];

/** Outlasts the 2.4 s arrival fade and the masthead's rise. */
const settleMs = 3000;
/** Outlasts the 1 s ease into parked house lights. */
const lightsOffMs = 3000;

const usage = "Usage: npm run rig:behavior -- [--url <origin>] [--only a11y|controls|states]";

function parseArgs(argv: readonly string[]) {
  const flags: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 2) {
    const [flag, value] = [argv[i], argv[i + 1]];
    if (!["--url", "--only"].includes(flag) || value === undefined) throw new Error(usage);
    flags[flag] = value;
  }
  const only = flags["--only"];
  if (only !== undefined && !phases.includes(only as Phase)) throw new Error(usage);
  return { url: flags["--url"] ?? null, only: (only as Phase | undefined) ?? null };
}

declare global {
  interface Window {
    __rigDraws: number;
    __setTabHidden(hidden: boolean): void;
  }
}

/** Counts the rig's draw calls (it is the page's only WebGL user) and lets the check fake a hidden tab. */
function instrument() {
  window.__rigDraws = 0;
  const proto = window.WebGL2RenderingContext?.prototype;
  if (proto) {
    const drawArrays = proto.drawArrays;
    proto.drawArrays = function (this: WebGL2RenderingContext, ...args: Parameters<typeof drawArrays>) {
      window.__rigDraws += 1;
      return drawArrays.apply(this, args);
    };
  }
  window.__setTabHidden = (hidden) => {
    // Plain values, not getters: tsx names arrow functions with a helper the page doesn't have.
    Object.defineProperty(document, "visibilityState", { configurable: true, value: hidden ? "hidden" : "visible" });
    Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
    document.dispatchEvent(new Event("visibilitychange"));
  };
}

/** Takes WebGL2 away, as on a browser without it. */
function withoutWebgl2() {
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
    if (kind === "webgl2") return null;
    return (getContext as (...args: unknown[]) => unknown).call(this, kind, ...rest);
  } as typeof getContext;
  delete (window as Partial<Window> & { WebGL2RenderingContext?: unknown }).WebGL2RenderingContext;
}

let failed = 0;
let passed = 0;
function report(viewport: Viewport, ok: boolean, name: string, detail = "") {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${viewport.label.padEnd(8)}  ${name}${detail ? `  (${detail})` : ""}`);
}

async function open(
  browser: Browser,
  origin: string,
  viewport: Viewport,
  { webgl = true, reducedMotion = false } = {},
) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    isMobile: viewport.touch,
    hasTouch: viewport.touch,
    reducedMotion: reducedMotion ? "reduce" : "no-preference",
  });
  await context.addInitScript(instrument);
  if (!webgl) await context.addInitScript(withoutWebgl2);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await load(page, origin);
  return { page, errors };
}

async function load(page: Page, origin: string) {
  await page.goto(`${origin}/`, { waitUntil: "networkidle" });
  await page.waitForSelector('[data-rig]:not([data-rig="pending"])', { state: "attached", timeout: 30_000 });
  await page.waitForTimeout(settleMs);
}

async function drawsDuring(page: Page, ms: number) {
  const before = await page.evaluate(() => window.__rigDraws);
  await page.waitForTimeout(ms);
  return (await page.evaluate(() => window.__rigDraws)) - before;
}

const rigAttribute = (page: Page, name: "data-rig" | "data-rig-mode") =>
  page.locator("[data-rig]").getAttribute(name);

/** The element at the target's centre is the target or inside it, never the rig. */
async function hitsItself(target: Locator) {
  await target.scrollIntoViewIfNeeded();
  return target.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return hit !== null && element.contains(hit) && !hit.closest("[data-rig]");
  });
}

async function checkAccessibility(browser: Browser, origin: string, viewport: Viewport) {
  const { page, errors } = await open(browser, origin, viewport);
  const say = (ok: boolean, name: string, detail?: string) => report(viewport, ok, name, detail);

  const layer = await page.evaluate(() => {
    const focusable = "a, button, input, select, textarea, [tabindex], [contenteditable]";
    const rig = document.querySelector("[data-rig]")!;
    const fly = document.querySelector('[data-rig-zone="open"]')!;
    return {
      rigHidden: rig.getAttribute("aria-hidden") === "true",
      rigInert: getComputedStyle(rig).pointerEvents === "none",
      flyHidden: fly.getAttribute("aria-hidden") === "true",
      focusable: rig.querySelectorAll(focusable).length + fly.querySelectorAll(focusable).length,
    };
  });
  say(layer.rigHidden && layer.flyHidden, "the rig and the fly space are aria-hidden");
  say(layer.rigInert, "the rig takes no pointer events");
  say(layer.focusable === 0, "nothing in the rig or the fly space is focusable");

  const withRig = await page.locator("body").ariaSnapshot();
  await page.evaluate(() => {
    document.querySelector("[data-rig]")?.remove();
    document.querySelector('[data-rig-zone="open"]')?.remove();
  });
  const withoutRig = await page.locator("body").ariaSnapshot();
  say(withRig === withoutRig, "the accessibility tree is the same with and without the rig");
  say((withRig.match(/button "Lights"/g) ?? []).length === 1, "the accessibility tree names Lights once");

  await load(page, origin);
  const stops: TabStop[] = [];
  for (let i = 0; i < 14; i += 1) {
    await page.keyboard.press("Tab");
    stops.push(
      await page.evaluate(() => {
        const element = document.activeElement!;
        return {
          name: (element.getAttribute("aria-label") ?? element.textContent ?? "").trim(),
          inRig: element.closest('[data-rig], [data-rig-zone="open"]') !== null,
          inNav: element.closest("nav") !== null,
        };
      }),
    );
  }
  const problems = tabOrderProblems(stops);
  say(problems.length === 0, "tab order: Skip to content, Lights, then the nav, and no stop in the rig", problems.join("; "));

  const lights = page.getByRole("button", { name: "Lights" });
  await lights.focus();
  const pressed = [await lights.getAttribute("aria-pressed")];
  await page.keyboard.press("Enter");
  pressed.push(await lights.getAttribute("aria-pressed"));
  await page.keyboard.press(" ");
  pressed.push(await lights.getAttribute("aria-pressed"));
  const kept = await lights.evaluate((element) => element === document.activeElement);
  say(
    pressed.join() === "true,false,true" && kept,
    "Enter and Space toggle Lights, aria-pressed follows, and focus stays",
    pressed.join(" → "),
  );
  say(errors.length === 0, "no page errors", errors.join(" | "));
  await page.context().close();
}

async function checkControls(browser: Browser, origin: string, viewport: Viewport) {
  const { page, errors } = await open(browser, origin, viewport);
  const say = (ok: boolean, name: string, detail?: string) => report(viewport, ok, name, detail);
  say((await drawsDuring(page, 1000)) > 5, "the live show is drawing");

  const tune = page.getByRole("button", { name: "Tune" });
  const tuneHits = await hitsItself(tune);
  await tune.click();
  say(tuneHits && (await tune.getAttribute("aria-expanded")) === "true", "Tune opens");
  const style = page.getByRole("checkbox").first();
  const styleLabel = style.locator("xpath=ancestor-or-self::label[1]");
  const styleBefore = await style.isChecked();
  const styleHits = await hitsItself(styleLabel);
  await styleLabel.click();
  say(styleHits && (await style.isChecked()) !== styleBefore, "a style option toggles");
  const vibe = page.getByRole("radio").nth(1);
  await vibe.locator("xpath=ancestor-or-self::label[1]").click();
  say(await vibe.isChecked(), "a vibe option selects");
  const reset = page.getByRole("button", { name: "Reset to defaults" });
  const resetHits = await hitsItself(reset);
  await reset.click();
  say(resetHits && (await style.isChecked()) === styleBefore, "Reset to defaults restores the taste profile");
  await tune.click();

  const save = page.getByRole("button", { name: "Save", exact: true }).first();
  const saveHits = await hitsItself(save);
  await save.click();
  const saved = page.getByRole("button", { name: "Saved", exact: true }).first();
  say(saveHits && (await saved.count()) > 0, "Save saves the event");
  if (await saved.count()) await saved.click();

  const storedActions = () =>
    page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([key]) => !key.includes("lights"))));
  const mark = page.getByRole("button", { name: "Mark attended", exact: true }).first();
  const markHits = await hitsItself(mark);
  const before = await storedActions();
  await mark.click();
  await page.waitForTimeout(400);
  const after = await storedActions();
  say(markHits && after !== before && after.includes("attendedEventIds"), "Mark attended records the event");
  await mark.click();

  const dismiss = page.getByRole("button", { name: "Dismiss", exact: true }).first();
  const dismissHits = await hitsItself(dismiss);
  await dismiss.click();
  const undo = page.getByRole("button", { name: /undo/i }).first();
  await undo.waitFor({ timeout: 3000 }).catch(() => undefined);
  say(dismissHits && (await undo.count()) > 0, "Dismiss removes the event and offers Undo");
  if (await undo.count()) await undo.click();

  const nextUp = page.locator("section", { has: page.getByRole("heading", { name: /next up/i }) }).getByRole("link");
  const nextUpCount = await nextUp.count();
  let nextUpHits = nextUpCount > 0;
  for (let i = 0; i < Math.min(nextUpCount, 3); i += 1) nextUpHits &&= await hitsItself(nextUp.nth(i));
  say(nextUpHits, "the Next up links are reachable through the rig", `${nextUpCount} links`);

  const titles = page.getByRole("main").getByRole("heading").getByRole("link");
  const titleCount = await titles.count();
  let titleHits = titleCount > 0;
  for (let i = 0; i < Math.min(titleCount, 4); i += 1) titleHits &&= await hitsItself(titles.nth(i));
  const href = titleCount ? await titles.first().getAttribute("href") : null;
  say(titleHits && /^https?:/.test(href ?? ""), "event title links reach their provenance through the rig", `${titleCount} links`);

  await page.evaluate(() => window.scrollTo(0, 0));
  say((await drawsDuring(page, 1000)) > 5, "the show is still drawing after the controls");

  const nav = page.getByRole("navigation", { name: "Primary navigation" });
  for (const [name, path] of [
    ["Events", "/events"],
    ["Artists", "/artists"],
    ["Venues", "/venues"],
    ["Saved", "/saved"],
    ["For You", "/"],
  ] as const) {
    const link = nav.getByRole("link", { name: new RegExp(`^\\d\\d ${name}\\b`) });
    const hits = await hitsItself(link);
    await link.click();
    await page.waitForURL((url) => url.pathname === path);
    await page.waitForTimeout(path === "/" ? 1500 : 300);
    const current = (await link.getAttribute("aria-current")) === "page";
    const rigs = await page.locator("[data-rig]").count();
    say(
      hits && current && rigs === (path === "/" ? 1 : 0),
      `the nav reaches ${name}, ${path === "/" ? "with" : "without"} the rig`,
    );
  }
  say(errors.length === 0, "no page errors", errors.join(" | "));
  await page.context().close();
}

async function checkStates(browser: Browser, origin: string, viewport: Viewport) {
  const say = (ok: boolean, name: string, detail?: string) => report(viewport, ok, name, detail);
  {
    const { page, errors } = await open(browser, origin, viewport);
    const lights = page.getByRole("button", { name: "Lights" });
    await lights.click();
    await page.waitForTimeout(lightsOffMs);
    say(
      (await rigAttribute(page, "data-rig-mode")) === "house" && (await drawsDuring(page, 1500)) === 0,
      "Lights off parks the rig in house lights and stops drawing",
    );
    await load(page, origin);
    say(
      (await rigAttribute(page, "data-rig-mode")) === "house" && (await drawsDuring(page, 1500)) === 0,
      "Lights off survives a reload, and the show never starts",
    );
    await lights.click();
    await page.waitForTimeout(500);
    say(
      (await rigAttribute(page, "data-rig-mode")) === "show" && (await drawsDuring(page, 1000)) > 5,
      "Lights on resumes the show",
    );

    await page.evaluate(() => window.__setTabHidden(true));
    await page.waitForTimeout(300);
    say((await drawsDuring(page, 1500)) === 0, "a hidden tab draws nothing");
    await page.evaluate(() => window.__setTabHidden(false));
    await page.waitForTimeout(300);
    say((await drawsDuring(page, 1000)) > 5, "a restored tab draws again");
    say(errors.length === 0, "no page errors with Lights and a hidden tab", errors.join(" | "));
    await page.context().close();
  }
  {
    const { page, errors } = await open(browser, origin, viewport, { reducedMotion: true });
    say(
      (await rigAttribute(page, "data-rig-mode")) === "still" && (await drawsDuring(page, 1500)) === 0,
      "reduce motion holds one still frame",
    );
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.waitForTimeout(800);
    say((await drawsDuring(page, 1000)) > 5, "turning reduce motion off starts the show at once");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForTimeout(800);
    say(
      (await rigAttribute(page, "data-rig-mode")) === "still" && (await drawsDuring(page, 1000)) === 0,
      "turning reduce motion on stops it at once",
    );
    say(errors.length === 0, "no page errors under reduce motion", errors.join(" | "));
    await page.context().close();
  }
  {
    const { page, errors } = await open(browser, origin, viewport, { webgl: false });
    say((await rigAttribute(page, "data-rig")) === "still", "without WebGL2 the CSS still takes over");
    const lights = page.getByRole("button", { name: "Lights" });
    await lights.click();
    say(
      (await lights.getAttribute("aria-pressed")) === "false" && (await rigAttribute(page, "data-rig-mode")) === "house",
      "Lights still toggles on the CSS still",
    );
    await lights.click();
    say(errors.length === 0, "no page errors without WebGL2", errors.join(" | "));
    await page.context().close();
  }
}

const checks: Record<Phase, typeof checkStates> = {
  a11y: checkAccessibility,
  controls: checkControls,
  states: checkStates,
};

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const origin = options.url ?? serve(root, 3500);
  await waitFor(origin);
  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--enable-gpu", "--ignore-gpu-blocklist"],
  });
  try {
    for (const viewport of viewports) {
      for (const phase of phases) {
        if (!options.only || options.only === phase) await checks[phase](browser, origin, viewport);
      }
    }
  } finally {
    await browser.close();
    await stopServers();
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch(async (error) => {
  console.error(error);
  await stopServers();
  process.exit(1);
});
