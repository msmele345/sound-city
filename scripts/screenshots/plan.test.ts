import { describe, expect, it } from "vitest";

import {
  blobBase,
  parseArgs,
  prTable,
  shotFile,
  touchShortfalls,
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
      out: "docs/screenshots/admin-ux/11-pickers",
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
