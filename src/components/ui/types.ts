// Shapes the shared warehouse primitives need. Public and admin views both
// build on these; keep this file free of view-specific types.

export type CatalogSource = {
  title: string;
  url: string;
  lastVerifiedAt: string;
};

export type VenueSignalCategory = "sound" | "crowd" | "room" | "door" | "layout";
