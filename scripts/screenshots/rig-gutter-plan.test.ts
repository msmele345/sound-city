import { gutterPins, gutterVerdict, type GutterSeries } from "./rig-gutter-plan";

/** A sweep from bar 54 to 74, a quarter bar apart: 32 reference samples up to bar 62, then 49 checked ones from bar 62. */
const sweep = (level: (bar: number) => number): GutterSeries => ({
  look: "red-room",
  width: 1440,
  samples: Array.from({ length: 81 }, (_, i) => {
    const bar = 54 + 0.25 * i;
    return { bar, gutter: level(bar) };
  }),
});

/** The batten chase's shape: a trough at 0.02 and a peak at 0.03 every 8 bars. */
const chase = (bar: number) => 0.025 - 0.005 * Math.cos((2 * Math.PI * (bar - 62)) / 8);

describe("gutter sweep pins", () => {
  it("pins every quarter bar from bar 54 to bar 74 of each look, in program seconds", () => {
    const pins = gutterPins();
    expect(pins).toHaveLength(6 * 81);
    const redRoom = pins.filter((pin) => pin.look === "red-room");
    expect(redRoom[0]).toEqual({ look: "red-room", bar: 54, seconds: 54 * 1.875 });
    expect(redRoom.at(-1)).toEqual({ look: "red-room", bar: 74, seconds: 74 * 1.875 });
    const cold = pins.filter((pin) => pin.look === "cold");
    expect(cold[4]!.seconds).toBeCloseTo(5 * 180 + 55 * 1.875, 9);
  });

  it("pins only the looks asked for", () => {
    const pins = gutterPins(["violet-haze"]);
    expect(new Set(pins.map((pin) => pin.look))).toEqual(new Set(["violet-haze"]));
    expect(pins).toHaveLength(81);
  });
});

describe("gutter sweep verdict", () => {
  it("passes a gutter that keeps chasing through the converge as it did in the 8 bars before", () => {
    expect(gutterVerdict(sweep(chase))).toEqual([]);
  });

  it("fails a gutter that drops more than 30% under the lowest it reached in bars 54 to 62, naming the bar", () => {
    // From bar 65 the gutter sits at 0.0134: 33% under the chase's 0.02 trough.
    const failures = gutterVerdict(sweep((bar) => (bar < 65 ? chase(bar) : 0.0134)));
    expect(failures).toHaveLength(37);
    expect(failures[0]).toMatch(/0\.01340 at bar 65\.00 is -33% of the lowest it reached in bars 54 to 62/);
  });

  it("fails a gutter that rises more than 30% over the highest it reached in bars 54 to 62", () => {
    const failures = gutterVerdict(sweep((bar) => (bar < 70 ? chase(bar) : 0.04)));
    expect(failures[0]).toMatch(/0\.04000 at bar 70\.00 is \+33% of the highest it reached in bars 54 to 62/);
  });

  it("checks bars 62 to 74 only: the reference bars can do anything", () => {
    expect(gutterVerdict(sweep((bar) => (bar === 58 ? 0.001 : chase(bar))))).toEqual([]);
  });

  it("fails a rise and a fall, each at least 10% of the checked bars' peak, inside 1 s", () => {
    // Quarter bars are 0.47 s apart: up at bar 64.25, down at bar 64.75 is 0.94 s.
    const level = (bar: number) => (bar === 64.25 || bar === 64.5 ? 0.0235 : 0.02);
    expect(gutterVerdict(sweep(level))).toEqual([expect.stringMatching(/reverses.*bar 64\.25/)]);
  });

  it("lets opposing changes more than 1 s apart pass", () => {
    const level = (bar: number) => (bar >= 64.25 && bar <= 64.75 ? 0.0235 : 0.02);
    expect(gutterVerdict(sweep(level))).toEqual([]);
  });
});
