import { describe, expect, it } from "vitest";

import {
  beforeCacheKey,
  blobBase,
  parseArgs,
  prTable,
  publishedFiles,
  shotFile,
  touchRegressions,
  touchShortfalls,
  verdictLines,
  viewports,
  type Shot,
} from "./plan";

const capture = async () => undefined;

describe("parseArgs", () => {
  it("compares develop with the working tree by default", () => {
    expect(parseArgs(["admin-ux/11-pickers"])).toEqual({
      key: "admin-ux/11-pickers",
      before: "origin/develop",
      after: null,
      afterUrl: null,
      cache: true,
      out: "docs/screenshots/admin-ux/11-pickers",
      publish: false,
    });
  });

  it("pushes the captures to the screenshots branch with --publish", () => {
    expect(parseArgs(["light-rig/01", "--publish"])).toMatchObject({ publish: true });
  });

  it("captures the after side from a server already running", () => {
    expect(parseArgs(["light-rig/01", "--after-url", "http://localhost:3000"])).toMatchObject({
      after: null,
      afterUrl: "http://localhost:3000",
    });
  });

  it("refuses an after ref and an after server together", () => {
    expect(() =>
      parseArgs(["light-rig/01", "--after", "feat/x", "--after-url", "http://localhost:3000"]),
    ).toThrow(/--after-url/);
  });

  it("recaptures the before side with --no-cache", () => {
    expect(parseArgs(["light-rig/01", "--no-cache", "--out", "/tmp/s"])).toMatchObject({
      cache: false,
      out: "/tmp/s",
    });
  });

  it("takes other refs and an output folder", () => {
    expect(
      parseArgs(["admin-ux/11-pickers", "--before", "main", "--after", "feat/x", "--out", "/tmp/shots"]),
    ).toMatchObject({ before: "main", after: "feat/x", out: "/tmp/shots" });
  });

  it("refuses a missing key or an unknown flag", () => {
    expect(() => parseArgs([])).toThrow(/Usage/);
    expect(() => parseArgs(["admin-ux/11", "--port", "3"])).toThrow(/--port/);
    expect(() => parseArgs(["admin-ux/11", "--before"])).toThrow(/--before/);
  });
});

describe("shotFile", () => {
  it("names the file by side, state, and width", () => {
    expect(shotFile("docs/screenshots/x", "before", "event-create", viewports[1])).toBe(
      "docs/screenshots/x/before/event-create-375.png",
    );
  });
});

describe("blobBase", () => {
  it.each([
    "git@github.com:msmele345/sound-city.git",
    "https://github.com/msmele345/sound-city.git",
    "https://github.com/msmele345/sound-city",
  ])("reads the GitHub repository from %s", (remote) => {
    expect(blobBase(remote, "feat/x")).toBe("https://github.com/msmele345/sound-city/blob/feat/x/");
  });
});

describe("prTable", () => {
  const shots: Shot[] = [
    { name: "event-create", title: "event create", path: "/admin", capture },
    { name: "signal-unchosen", title: "signal, no venue", path: "/admin", sides: ["after"], capture },
  ];

  it("puts before above after for each state, one column per width", () => {
    const table = prTable(shots, "docs/s/x", "https://github.com/o/r/blob/b/");
    const img = (side: string, name: string, tag: string) =>
      `![](https://github.com/o/r/blob/b/docs/s/x/${side}/${name}-${tag}.png?raw=true)`;

    expect(table.split("\n")).toEqual([
      "| | 1024×768 | 375×812 |",
      "|---|---|---|",
      `| Before: event create | ${img("before", "event-create", "1024")} | ${img("before", "event-create", "375")} |`,
      `| After: event create | ${img("after", "event-create", "1024")} | ${img("after", "event-create", "375")} |`,
      `| After: signal, no venue | ${img("after", "signal-unchosen", "1024")} | ${img("after", "signal-unchosen", "375")} |`,
    ]);
  });
});

describe("publishedFiles", () => {
  it("maps each capture in the output folder to the key's folder on the screenshots branch", () => {
    const shots: Shot[] = [
      { name: "event-create", title: "event create", path: "/admin", capture },
      { name: "signal-unchosen", title: "signal, no venue", path: "/admin", sides: ["after"], capture },
    ];

    expect(publishedFiles(shots, "admin-ux/11", "/tmp/out", [viewports[1]])).toEqual([
      { file: "/tmp/out/before/event-create-375.png", path: "admin-ux/11/before/event-create-375.png" },
      { file: "/tmp/out/after/event-create-375.png", path: "admin-ux/11/after/event-create-375.png" },
      { file: "/tmp/out/after/signal-unchosen-375.png", path: "admin-ux/11/after/signal-unchosen-375.png" },
    ]);
  });
});

describe("touchShortfalls", () => {
  it("lists targets under 44px in either direction", () => {
    expect(
      touchShortfalls([
        { label: "Create", width: 80, height: 44 },
        { label: "Lemtom", width: 70, height: 36 },
        { label: "×", width: 30, height: 48 },
      ]),
    ).toEqual(["Lemtom (70×36)", "× (30×48)"]);
  });
});

describe("beforeCacheKey", () => {
  const sources = ["export const shots = [];", "export function shotFile() {}"];

  it("is the same for the same commit and capture code", () => {
    expect(beforeCacheKey("abc123", sources)).toBe(beforeCacheKey("abc123", [...sources]));
  });

  it("changes when the before commit changes", () => {
    expect(beforeCacheKey("abc123", sources)).not.toBe(beforeCacheKey("def456", sources));
  });

  it("changes when any capture code changes", () => {
    expect(beforeCacheKey("abc123", sources)).not.toBe(
      beforeCacheKey("abc123", [sources[0], "export function shotFile() { return 1; }"]),
    );
  });
});

describe("verdictLines", () => {
  it("reports change and sideways scroll per state and width", () => {
    expect(
      verdictLines([
        { name: "for-you-cold", tag: "1024", changed: 0.123, overflow: 0 },
        { name: "for-you-cold", tag: "375", changed: 0, overflow: 0 },
        { name: "lights-off", tag: "375", changed: null, overflow: 0 },
      ]),
    ).toEqual([
      "  ok     for-you-cold 1024: 12.3% changed",
      "  ok     for-you-cold 375: unchanged",
      "  ok     lights-off 375: new state, no before",
    ]);
  });

  it("flags a page wider than the viewport", () => {
    expect(verdictLines([{ name: "for-you-cold", tag: "375", changed: 0.004, overflow: 18 }])).toEqual([
      "  CHECK  for-you-cold 375: 0.4% changed, scrolls sideways by 18px",
    ]);
  });
});

describe("touchRegressions", () => {
  it("reports only targets under 44px that the before side did not have", () => {
    expect(
      touchRegressions(
        { "for-you": ["Night Bus (92×36)"], admin: ["× (30×48)"] },
        { "for-you": ["Night Bus (92×36)", "Lights (40×40)"], admin: ["× (30×48)"], "new-state": ["Go (30×30)"] },
      ),
    ).toEqual([
      "for-you: new under 44px: Lights (40×40)",
      "admin: no new targets under 44px",
      "new-state: under 44px: Go (30×30)",
    ]);
  });
});
