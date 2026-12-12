import { interpolateOklch } from "./color";
import { looks, type Oklch } from "./looks";

const signalHue = 64;
const amberHalfWidth = 25;
const minVisibleChroma = 0.03;

function isInAmberBand(color: Oklch) {
  const hue = ((color.h % 360) + 360) % 360;
  const nearAmber =
    hue >= signalHue - amberHalfWidth && hue <= signalHue + amberHalfWidth;
  return nearAmber && color.c >= minVisibleChroma;
}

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
        expect(
          isInAmberBand(color),
          `${look.name} ${fixture} is oklch(${color.l} ${color.c} ${color.h})`,
        ).toBe(false);
      }
    }
  });

  it("stay out of the signal amber band across 100 samples of every consecutive look crossfade", () => {
    const samples = 100;
    for (let i = 0; i < looks.length; i += 1) {
      const from = looks[i]!;
      const to = looks[(i + 1) % looks.length]!;
      for (const fixture of Object.keys(from.colors) as (keyof typeof from.colors)[]) {
        for (let s = 0; s <= samples; s += 1) {
          const color = interpolateOklch(
            from.colors[fixture],
            to.colors[fixture],
            s / samples,
          );
          expect(
            isInAmberBand(color),
            `${from.name} -> ${to.name} ${fixture} at ${s}/${samples} is oklch(${color.l} ${color.c} ${color.h})`,
          ).toBe(false);
        }
      }
    }
  });
});
