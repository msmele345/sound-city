import type { RigZones } from "./zones";

/** Measured page layouts at the three widths the rig is checked at, shared by the rig's tests. */
export const desktopViewport = { width: 1440, height: 900 };
export const desktopZones: RigZones = {
  column: { left: 144, top: 32, right: 1296, bottom: 2400 },
  flyBottom: 410,
  stageBottom: 410,
  wordmark: { left: 144, top: 438, right: 660, bottom: 550 },
  stripe: { left: 144, top: 574, right: 1296, bottom: 582 },
  body: { top: 0, height: 2400 },
};

export const laptopViewport = { width: 1024, height: 768 };
export const laptopZones: RigZones = {
  column: { left: 48, top: 32, right: 976, bottom: 2200 },
  flyBottom: 355,
  stageBottom: 355,
  wordmark: { left: 48, top: 383, right: 540, bottom: 485 },
  stripe: { left: 48, top: 509, right: 976, bottom: 517 },
  body: { top: 0, height: 2200 },
};

export const phoneViewport = { width: 375, height: 812 };
export const phoneZones: RigZones = {
  column: { left: 20, top: 32, right: 355, bottom: 2400 },
  flyBottom: 292,
  stageBottom: 292,
  wordmark: { left: 20, top: 320, right: 355, bottom: 376 },
  stripe: { left: 20, top: 400, right: 355, bottom: 408 },
  body: { top: 0, height: 2400 },
};

export const standardLayouts = [
  { label: "1440x900", viewport: desktopViewport, zones: desktopZones },
  { label: "1024x768", viewport: laptopViewport, zones: laptopZones },
  { label: "375x812", viewport: phoneViewport, zones: phoneZones },
] as const;
