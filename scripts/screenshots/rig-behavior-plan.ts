/** The pure half of the rig behavior check (`rig-behavior.ts`). */

/** One keyboard stop on For You, read off `document.activeElement` after a Tab. */
export type TabStop = { name: string; inRig: boolean; inNav: boolean };

/**
 * The rig takes no tab stops, and Lights sits between Skip to content (always
 * first) and the nav, as the design contract places it. Returns what is wrong,
 * empty when nothing is.
 */
export function tabOrderProblems(stops: readonly TabStop[]): string[] {
  const problems = stops.flatMap((stop, i) =>
    stop.inRig ? [`Tab stop ${i + 1} is inside the rig or the fly space`] : [],
  );
  const skip = stops.findIndex((stop) => /^skip to content$/i.test(stop.name));
  const lights = stops.findIndex((stop) => stop.name === "Lights");
  const nav = stops.findIndex((stop) => stop.inNav);

  if (skip !== 0) problems.push("Skip to content is not the first tab stop");
  if (lights === -1) {
    problems.push("Lights is not in the tab order");
  } else if (nav !== -1 && lights > nav) {
    problems.push("Lights should come before the nav, after Skip to content");
  }
  return problems;
}
