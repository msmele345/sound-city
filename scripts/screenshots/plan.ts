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
  /** Shot list under `scripts/screenshots/shots/`, also the folder under `docs/screenshots/`. */
  key: string;
  before: string;
  /** A ref to check out, or null for the working tree. */
  after: string | null;
  out: string;
};

const usage =
  "Usage: npm run screenshots:pr -- <key> [--before <ref>] [--after <ref>] [--out <dir>]";

export function parseArgs(argv: readonly string[]): Options {
  const [key, ...rest] = argv;
  if (!key || key.startsWith("--")) throw new Error(usage);

  const flags: Record<string, string> = {};
  for (let i = 0; i < rest.length; i += 2) {
    const flag = rest[i];
    const value = rest[i + 1];
    if (!["--before", "--after", "--out"].includes(flag)) {
      throw new Error(`Unknown option ${flag}. ${usage}`);
    }
    if (value === undefined || value.startsWith("--")) {
      throw new Error(`${flag} needs a value. ${usage}`);
    }
    flags[flag] = value;
  }

  return {
    key,
    before: flags["--before"] ?? "origin/develop",
    after: flags["--after"] ?? null,
    out: flags["--out"] ?? `docs/screenshots/${key}`,
  };
}

export function shotFile(out: string, side: Side, name: string, viewport: Viewport) {
  return `${out}/${side}/${name}-${viewport.tag}.png`;
}

/** The prefix for a committed file's URL on GitHub, from the origin remote and branch. */
export function blobBase(remote: string, branch: string) {
  const repo = remote
    .replace(/^git@github\.com:/, "")
    .replace(/^https:\/\/github\.com\//, "")
    .replace(/\.git$/, "");
  return `https://github.com/${repo}/blob/${branch}/`;
}

/** The PR body's screenshot table: a row per side of each state, a column per width. */
export function prTable(
  shots: readonly Shot[],
  out: string,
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
        (viewport) => `![](${base}${shotFile(out, side, shot.name, viewport)}?raw=true)`,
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
