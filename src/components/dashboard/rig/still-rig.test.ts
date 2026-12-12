import { themeTokens, zoneCeilings } from "./ceilings";
import { clipToSrgb, oklchToLinearSrgb, relativeLuminance } from "./color";
import { looks } from "./looks";
import { floorTintColor } from "./still-rig";

const bgLuminance = relativeLuminance(clipToSrgb(oklchToLinearSrgb(themeTokens.bg)));
const floorMidpoint = bgLuminance + 0.5 * (zoneCeilings.floor - bgLuminance);

describe("CSS still floor tint", () => {
  it("stays under the floor ceiling and reaches at least halfway from --color-bg for every look", () => {
    for (const look of looks) {
      const tint = floorTintColor(look.colors.haze, 1);
      expect(tint, look.name).not.toBeNull();
      const lum = relativeLuminance(clipToSrgb(oklchToLinearSrgb(tint!)));
      expect(lum, look.name).toBeLessThanOrEqual(zoneCeilings.floor);
      expect(lum, look.name).toBeGreaterThanOrEqual(floorMidpoint);
    }
  });

  it("never drops darker than --color-bg at any haze density", () => {
    for (const density of [0.1, 0.5, 1]) {
      const tint = floorTintColor(looks[0]!.colors.haze, density)!;
      const lum = relativeLuminance(clipToSrgb(oklchToLinearSrgb(tint)));
      expect(lum).toBeGreaterThanOrEqual(bgLuminance);
      expect(lum).toBeLessThanOrEqual(zoneCeilings.floor);
    }
  });

  it("returns null when haze is off, as in house lights", () => {
    expect(floorTintColor(looks[0]!.colors.haze, 0)).toBeNull();
  });
});
