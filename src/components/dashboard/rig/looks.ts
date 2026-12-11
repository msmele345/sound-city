/**
 * The rig's four looks as OKLCH data. This module is the only place rig colors
 * exist: they are not theme tokens, and lint keeps interface code from
 * importing them.
 */

export type Oklch = { l: number; c: number; h: number };

export type LookId = "red-room" | "violet-haze" | "split" | "cold";

export type Look = {
  id: LookId;
  name: string;
  colors: { frame: Oklch; bars: Oklch; beams: Oklch; haze: Oklch };
};

const red: Oklch = { l: 0.6, c: 0.23, h: 27 };
const violet: Oklch = { l: 0.55, c: 0.25, h: 300 };
const magenta: Oklch = { l: 0.6, c: 0.26, h: 330 };
const deepBlue: Oklch = { l: 0.45, c: 0.2, h: 265 };
const coldWhite: Oklch = { l: 0.95, c: 0.02, h: 250 };

/** House lights keep the overhead frame in cold white. */
export const houseFrameColor: Oklch = coldWhite;

/** Broadcast order: look n owns the nth 3-minute window of the cycle. */
export const looks: readonly Look[] = [
  {
    id: "red-room",
    name: "Red room",
    colors: { frame: coldWhite, bars: red, beams: red, haze: red },
  },
  {
    id: "violet-haze",
    name: "Violet haze",
    colors: { frame: coldWhite, bars: violet, beams: violet, haze: magenta },
  },
  {
    id: "split",
    name: "Split",
    colors: { frame: coldWhite, bars: red, beams: violet, haze: violet },
  },
  {
    id: "cold",
    name: "Cold",
    colors: { frame: coldWhite, bars: deepBlue, beams: coldWhite, haze: deepBlue },
  },
];
