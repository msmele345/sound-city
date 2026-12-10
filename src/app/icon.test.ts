// @vitest-environment jsdom
import { readFile } from "node:fs/promises";
import path from "node:path";

// Next serves src/app/icon.svg as the app icon and links it from every page,
// so browsers stop probing the missing /favicon.ico.
const iconPath = path.resolve(process.cwd(), "src/app/icon.svg");

// sRGB of --color-bg-deep and --color-signal in globals.css.
const concrete = "#080a0d";
const signalAmber = "#ffa02e";

describe("app icon", () => {
  it("is a square warehouse mark in concrete and signal amber only", async () => {
    const svgText = await readFile(iconPath, "utf8");
    const svg = new DOMParser().parseFromString(svgText, "image/svg+xml");

    expect(svg.querySelector("parsererror")).toBeNull();
    const root = svg.documentElement;
    expect(root.tagName).toBe("svg");
    const [, , width, height] = (root.getAttribute("viewBox") ?? "").split(/\s+/);
    expect(width).toBeTruthy();
    expect(width).toBe(height);
    expect(svg.querySelector("text")).toBeNull();

    const colors = new Set(svgText.toLowerCase().match(/#[0-9a-f]{6}\b/g));
    expect(colors).toEqual(new Set([concrete, signalAmber]));
  });
});
