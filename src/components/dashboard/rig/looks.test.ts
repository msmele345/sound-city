import { looks } from "./looks";

const signalHue = 64;
const amberHalfWidth = 25;
const minVisibleChroma = 0.03;

describe("rig looks", () => {
  it("are the four looks of the broadcast program, in order", () => {
    expect(looks.map((look) => look.name)).toEqual([
      "Red room",
      "Violet haze",
      "Split",
      "Cold",
    ]);
  });

  it("keep every color out of the signal amber band", () => {
    for (const look of looks) {
      for (const [fixture, color] of Object.entries(look.colors)) {
        const nearAmber =
          color.h >= signalHue - amberHalfWidth &&
          color.h <= signalHue + amberHalfWidth;
        expect(
          nearAmber && color.c >= minVisibleChroma,
          `${look.name} ${fixture} is oklch(${color.l} ${color.c} ${color.h})`,
        ).toBe(false);
      }
    }
  });
});
