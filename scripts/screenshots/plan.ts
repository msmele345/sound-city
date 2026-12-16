import { createHash } from "node:crypto";

import type { Locator, Page } from "playwright";

export type Side = "before" | "after";

export type Viewport = {
  tag: string;
  label: string;
  width: number;
  height: number;
  /** Emulate a phone: touch input, so `pointer-coarse:` rules apply. */
  touch: boolean;
};

export const viewports: readonly Viewport[] = [
  { tag: "1024", label: "1024×768", width: 1024, height: 768, touch: false },
  { tag: "375", label: "375×812", width: 375, height: 812, touch: true },
];

/** One UI state to capture on each side, at each width. */
export type Shot = {
  /** File stem: `event-create` gives `event-create-1024.png`. */
  name: string;
  /** Row label in the PR table: "event create" gives "Before: event create". */
  title: string;
  /** Page to open, relative to the server root. */
  path: string;
  /** Sides that have this state. Defaults to both. */
  sides?: readonly Side[];
  /** Brings the page into the state. Returns the region to capture, or nothing for the viewport. */
  capture: (page: Page) => Promise<Locator | undefined>;
};

export type Options = {
  /** Shot list under `scripts/screenshots/shots/`, also the folder under `docs/screenshots/` and on the screenshots branch. */
  key: string;
  before: string;
  /** A ref to check out, or null for the working tree. */
  after: string | null;
  /** A fixture server already running on the working tree, such as `npm run dev:screenshots`. */
  afterUrl: string | null;
  /** Reuse before captures from an earlier run at the same commit and capture code. */
  cache: boolean;
  /** Local folder for the captures. Git ignores the default. */
  out: string;
  /** Push the captures to the screenshots branch and print the PR table. */
  publish: boolean;
};

/** The branch that holds PR screenshots. It is never merged, so develop carries no images. */
export const screenshotsBranch = "screenshots";

const usage =
  "Usage: npm run screenshots:pr -- <key> [--before <ref>] [--after <ref> | --after-url <origin>] [--out <dir>] [--no-cache] [--publish]";

const valued = ["--before", "--after", "--after-url", "--out"];

export function parseArgs(argv: readonly string[]): Options {
  const [key, ...rest] = argv;
  if (!key || key.startsWith("--")) throw new Error(usage);

  const flags: Record<string, string> = {};
  let cache = true;
  let publish = false;
  for (let i = 0; i < rest.length; i += 1) {
    const flag = rest[i];
    if (flag === "--no-cache") {
      cache = false;
      continue;
    }
    if (flag === "--publish") {
      publish = true;
      continue;
    }
    if (!valued.includes(flag)) throw new Error(`Unknown option ${flag}. ${usage}`);
    const value = rest[i + 1];
    if (value === undefined || value.startsWith("--")) {
      throw new Error(`${flag} needs a value. ${usage}`);
    }
    flags[flag] = value;
    i += 1;
  }
  if (flags["--after"] && flags["--after-url"]) {
    throw new Error(`Pass --after or --after-url, not both. ${usage}`);
  }

  return {
    key,
    before: flags["--before"] ?? "origin/develop",
    after: flags["--after"] ?? null,
    afterUrl: flags["--after-url"] ?? null,
    cache,
    out: flags["--out"] ?? `docs/screenshots/${key}`,
    publish,
  };
}

/**
 * Names the before captures of one commit taken by one version of the capture
 * code, so a rerun during a slice skips the before checkout and server.
 */
export function beforeCacheKey(sha: string, sources: readonly string[]) {
  const hash = createHash("sha256").update(sha);
  for (const source of sources) hash.update("\0").update(source);
  return hash.digest("hex").slice(0, 16);
}

/** One after capture compared with its before capture. */
export type Measure = {
  name: string;
  tag: string;
  /** Share of pixels that differ from before, or null when the state has no before. */
  changed: number | null;
  /** How far the page scrolls sideways, in CSS pixels. */
  overflow: number;
};

/** The printed verdict: one line per after capture, CHECK on anything a reader must look at. */
export function verdictLines(measures: readonly Measure[]) {
  return measures.map(({ name, tag, changed, overflow }) => {
    const parts = [
      changed === null
        ? "new state, no before"
        : changed === 0
          ? "unchanged"
          : `${(changed * 100).toFixed(1)}% changed`,
    ];
    if (overflow > 0) parts.push(`scrolls sideways by ${overflow}px`);
    const mark = overflow > 0 ? "CHECK" : "ok   ";
    return `  ${mark}  ${name} ${tag}: ${parts.join(", ")}`;
  });
}

export function shotFile(out: string, side: Side, name: string, viewport: Viewport) {
  return `${out}/${side}/${name}-${viewport.tag}.png`;
}

/** The prefix for a committed file's URL on GitHub, from the origin remote and a branch or commit. */
export function blobBase(remote: string, ref: string) {
  const repo = remote
    .replace(/^git@github\.com:/, "")
    .replace(/^https:\/\/github\.com\//, "")
    .replace(/\.git$/, "");
  return `https://github.com/${repo}/blob/${ref}/`;
}

/** Each capture of the shot list, with its path under the key's folder on the screenshots branch. */
export function publishedFiles(
  shots: readonly Shot[],
  key: string,
  out: string,
  widths: readonly Viewport[] = viewports,
) {
  return shots.flatMap((shot) =>
    (shot.sides ?? (["before", "after"] as const)).flatMap((side) =>
      widths.map((viewport) => ({
        file: shotFile(out, side, shot.name, viewport),
        path: shotFile(key, side, shot.name, viewport),
      })),
    ),
  );
}

/** The PR body's screenshot table: a row per side of each state, a column per width. */
export function prTable(
  shots: readonly Shot[],
  folder: string,
  base: string,
  widths: readonly Viewport[] = viewports,
) {
  const header = [
    `| | ${widths.map((viewport) => viewport.label).join(" | ")} |`,
    `|---|${widths.map(() => "---").join("|")}|`,
  ];
  const rows = shots.flatMap((shot) =>
    (shot.sides ?? (["before", "after"] as const)).map((side) => {
      const images = widths.map(
        (viewport) => `![](${base}${shotFile(folder, side, shot.name, viewport)}?raw=true)`,
      );
      const sideLabel = side === "before" ? "Before" : "After";
      return `| ${sideLabel}: ${shot.title} | ${images.join(" | ")} |`;
    }),
  );
  return [...header, ...rows].join("\n");
}

export type TouchTarget = { label: string; width: number; height: number };

/** Targets smaller than the 44px touch size from docs/ux-redesign.md. */
export function touchShortfalls(targets: readonly TouchTarget[], min = 44) {
  return targets
    .filter((target) => target.width < min || target.height < min)
    .map((target) => `${target.label} (${target.width}×${target.height})`);
}

/** Shortfalls per state name, from the phone capture of one side. */
export type TouchReport = Record<string, readonly string[]>;

/** One line per after state: the targets under 44px the before side did not have. */
export function touchRegressions(before: TouchReport, after: TouchReport) {
  return Object.entries(after).map(([name, shortfalls]) => {
    const earlier = before[name];
    if (!earlier) {
      return shortfalls.length === 0
        ? `${name}: every touch target is at least 44px`
        : `${name}: under 44px: ${shortfalls.join(", ")}`;
    }
    const fresh = shortfalls.filter((shortfall) => !earlier.includes(shortfall));
    return fresh.length === 0
      ? `${name}: no new targets under 44px`
      : `${name}: new under 44px: ${fresh.join(", ")}`;
  });
}
