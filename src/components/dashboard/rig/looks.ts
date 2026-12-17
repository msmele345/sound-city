/**
 * The rig's six looks as OKLCH data. This module is the only place rig colors
 * exist: they are not theme tokens, and lint keeps interface code from
 * importing them.
 */

export type Oklch = { l: number; c: number; h: number };

export type LookId =
  | "red-room"
  | "cyan-cut"
  | "violet-haze"
  | "green-rig"
  | "acid-split"
  | "cold";

/** What each fixture role shows. A row's fixtures all take one of these. */
export type FixtureColors = {
  /** The LED line along each truss row's lower chord. */
  strips: Oklch;
  battens: Oklch;
  beams: Oklch;
  lenses: Oklch;
};

export type Look = {
  id: LookId;
  name: string;
  room: { haze: Oklch; backWall: Oklch };
  fixtures: FixtureColors;
  /**
   * The second hero row's beams, when they differ from `fixtures.beams`: a fan
   * of a contrasting color behind the front row. That row's lenses, strip and
   * battens keep `fixtures`.
   */
  secondRowBeams?: Oklch;
};

const red: Oklch = { l: 0.6, c: 0.23, h: 27 };
const violet: Oklch = { l: 0.55, c: 0.25, h: 300 };
const magenta: Oklch = { l: 0.6, c: 0.26, h: 330 };
const deepBlue: Oklch = { l: 0.45, c: 0.2, h: 265 };
const coldWhite: Oklch = { l: 0.95, c: 0.02, h: 250 };
const cyan: Oklch = { l: 0.8, c: 0.13, h: 200 };
const green: Oklch = { l: 0.75, c: 0.2, h: 150 };
const deepGreen: Oklch = { l: 0.45, c: 0.12, h: 150 };

/** House lights show the bare rig under a cold white work light. */
export const workLightColor: Oklch = coldWhite;

/** Broadcast order: look n owns the nth 3-minute window of the cycle. */
export const looks: readonly Look[] = [
  {
    id: "red-room",
    name: "Red room",
    room: { haze: red, backWall: red },
    fixtures: { strips: red, battens: red, beams: red, lenses: red },
  },
  {
    id: "cyan-cut",
    name: "Cyan cut",
    room: { haze: red, backWall: red },
    fixtures: { strips: red, battens: red, beams: cyan, lenses: coldWhite },
  },
  {
    id: "violet-haze",
    name: "Violet haze",
    room: { haze: magenta, backWall: violet },
    fixtures: { strips: violet, battens: violet, beams: violet, lenses: violet },
  },
  {
    id: "green-rig",
    name: "Green rig",
    room: { haze: deepGreen, backWall: deepGreen },
    fixtures: { strips: green, battens: green, beams: green, lenses: green },
    // Prototype: a cold-white fan from the second row, over the green front row.
    secondRowBeams: coldWhite,
  },
  {
    id: "acid-split",
    name: "Acid split",
    // Green on magenta, not on red: red and green light add up to amber.
    room: { haze: magenta, backWall: violet },
    fixtures: { strips: magenta, battens: magenta, beams: green, lenses: magenta },
  },
  {
    id: "cold",
    name: "Cold",
    room: { haze: deepBlue, backWall: deepBlue },
    fixtures: { strips: deepBlue, battens: deepBlue, beams: coldWhite, lenses: coldWhite },
  },
];
