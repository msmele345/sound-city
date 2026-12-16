import { tabOrderProblems, type TabStop } from "./rig-behavior-plan";

const stop = (name: string, where: Partial<TabStop> = {}): TabStop => ({
  name,
  inRig: false,
  inNav: false,
  ...where,
});

describe("tabOrderProblems", () => {
  it("accepts Skip to content, then Lights, then the nav", () => {
    const stops = [stop("Skip to content"), stop("Lights"), stop("01 For You", { inNav: true }), stop("02 Events", { inNav: true })];
    expect(tabOrderProblems(stops)).toEqual([]);
  });

  it("reports a stop inside the rig", () => {
    const stops = [stop("Skip to content"), stop("", { inRig: true }), stop("Lights"), stop("01 For You", { inNav: true })];
    expect(tabOrderProblems(stops)).toEqual([expect.stringMatching(/stop 2 .*rig/i)]);
  });

  it("reports Lights missing, or out of place between Skip and the nav", () => {
    expect(tabOrderProblems([stop("Skip to content"), stop("01 For You", { inNav: true })])).toEqual([
      expect.stringMatching(/Lights/),
    ]);
    expect(
      tabOrderProblems([stop("Skip to content"), stop("01 For You", { inNav: true }), stop("Lights")]),
    ).toEqual([expect.stringMatching(/Lights.*before the nav/)]);
  });

  it("reports Skip to content when it isn't the first stop", () => {
    expect(tabOrderProblems([stop("Lights"), stop("Skip to content"), stop("01 For You", { inNav: true })])).toEqual([
      expect.stringMatching(/Skip to content.*first/),
    ]);
  });
});
