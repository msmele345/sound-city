import { isInAmberBand, linearSrgbToOklch, nonNegativeLinear, oklchToLinearSrgb } from "./color";
import { looks, workLightColor, type Look, type Oklch } from "./looks";

const gamutTolerance = 1e-4;

function namedColors(look: Look): [string, Oklch][] {
  return [
    ...Object.entries(look.room).map(([role, color]): [string, Oklch] => [`room ${role}`, color]),
    ...Object.entries(look.fixtures).map(([role, color]): [string, Oklch] => [`${role}`, color]),
    ...(look.secondRowBeams ? [["second row beams", look.secondRowBeams] as [string, Oklch]] : []),
  ];
}

describe("rig looks", () => {
  it("are the six looks of the broadcast program, in order", () => {
    expect(looks.map((look) => look.name)).toEqual([
      "Red room",
      "Cyan cut",
      "Violet haze",
      "Green rig",
      "Acid split",
      "Cold",
    ]);
    expect(looks.map((look) => look.id)).toEqual([
      "red-room",
      "cyan-cut",
      "violet-haze",
      "green-rig",
      "acid-split",
      "cold",
    ]);
  });

  it("keep every color inside the sRGB gamut", () => {
    for (const look of looks) {
      for (const [role, color] of namedColors(look)) {
        const { r, g, b } = oklchToLinearSrgb(color);
        for (const channel of [r, g, b]) {
          expect(
            channel,
            `${look.name} ${role} is oklch(${color.l} ${color.c} ${color.h})`,
          ).toBeGreaterThanOrEqual(-gamutTolerance);
          expect(
            channel,
            `${look.name} ${role} is oklch(${color.l} ${color.c} ${color.h})`,
          ).toBeLessThanOrEqual(1 + gamutTolerance);
        }
      }
    }
  });

  it("keep every color out of the signal amber band", () => {
    for (const look of looks) {
      for (const [role, color] of namedColors(look)) {
        expect(
          isInAmberBand(color),
          `${look.name} ${role} is oklch(${color.l} ${color.c} ${color.h})`,
        ).toBe(false);
      }
    }
  });

  it("never mix to amber where two of their lights overlap on screen, within a look or across a change", () => {
    // Light adds: green beams crossing red haze read as yellow-amber even though
    // neither color is amber. A rolling dark change shows both looks at once.
    const ratios = 100;
    const mixesToAmber: string[] = [];
    for (let n = 0; n < looks.length; n += 1) {
      const current = looks[n]!;
      const next = looks[(n + 1) % looks.length]!;
      const lights = [
        ...namedColors(current).map(([role, color]): [string, Oklch] => [`${current.name} ${role}`, color]),
        ...namedColors(next).map(([role, color]): [string, Oklch] => [`${next.name} ${role}`, color]),
      ];
      for (let i = 0; i < lights.length; i += 1) {
        for (let j = i + 1; j < lights.length; j += 1) {
          const a = nonNegativeLinear(lights[i]![1]);
          const b = nonNegativeLinear(lights[j]![1]);
          for (let k = 0; k <= ratios; k += 1) {
            const t = k / ratios;
            const mix = linearSrgbToOklch({
              r: (1 - t) * a.r + t * b.r,
              g: (1 - t) * a.g + t * b.g,
              b: (1 - t) * a.b + t * b.b,
            });
            if (isInAmberBand(mix)) {
              mixesToAmber.push(`${lights[i]![0]} + ${lights[j]![0]}`);
              break;
            }
          }
        }
      }
    }
    expect([...new Set(mixesToAmber)]).toEqual([]);
  });

  it("light each look's truss strips in its room color", () => {
    const strips = Object.fromEntries(
      looks.map((look) => [look.name, look.fixtures.strips]),
    );
    const hues = Object.fromEntries(
      Object.entries(strips).map(([name, color]) => [name, Math.round(color.h)]),
    );
    expect(hues).toEqual({
      "Red room": 27,
      "Cyan cut": 27,
      "Violet haze": 300,
      "Green rig": 150,
      "Acid split": 330,
      Cold: 265,
    });
    for (const color of Object.values(strips)) {
      expect(color.c).toBeGreaterThan(0.1);
    }
  });

  it("throws cold-white beams from Green rig's second row over a green front row, and no other look sets a second row", () => {
    const green = looks.find((look) => look.id === "green-rig")!;
    expect(green.secondRowBeams).toBeDefined();
    expect(green.secondRowBeams!.l).toBeGreaterThan(0.9);
    expect(green.secondRowBeams!.c).toBeLessThan(0.03);
    expect(green.fixtures.beams.c).toBeGreaterThan(0.1);
    expect(Math.round(green.fixtures.beams.h)).toBe(150);
    for (const look of looks.filter((look) => look.id !== "green-rig")) {
      expect(look.secondRowBeams, look.name).toBeUndefined();
    }
  });

  it("keeps the work light a cold white", () => {
    expect(workLightColor.l).toBeGreaterThan(0.9);
    expect(workLightColor.c).toBeLessThan(0.03);
  });
});
