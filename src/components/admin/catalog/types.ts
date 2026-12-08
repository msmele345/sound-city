import type { CatalogSource, VenueSignalCategory } from "@/components/ui/types";

export type ProvenanceInput = CatalogSource;

export type ProvenanceRecord = CatalogSource & {
  id?: string;
};

export type VenueSignalRecord = {
  id: string;
  venueSlug: string;
  category: VenueSignalCategory;
  value: string;
  source: ProvenanceRecord;
};

export type VenueRecord = {
  id: string;
  citySlug: string;
  name: string;
  slug: string;
  neighborhood: string;
  address: string;
  capacity: number | null;
  source: ProvenanceRecord;
  signals: VenueSignalRecord[];
};

export type ArtistLinkKind =
  | "official"
  | "soundcloud"
  | "bandcamp"
  | "youtube"
  | "resident-advisor";

export type ArtistLinkRecord = {
  id: string;
  artistSlug: string;
  kind: ArtistLinkKind;
  label: string;
  url: string;
  source: ProvenanceRecord;
};

export type ArtistRecord = {
  id: string;
  citySlug: string;
  name: string;
  slug: string;
  bio: string;
  styles: string[];
  showcase: boolean;
  source: ProvenanceRecord;
  links: ArtistLinkRecord[];
};

/** A venue or artist as a picker offers it. */
export type CatalogChoice = { name: string; slug: string };

export type EventRecord = {
  id: string;
  citySlug: string;
  title: string;
  slug: string;
  startsAt: string;
  venue: Pick<VenueRecord, "name" | "neighborhood" | "slug">;
  artists: Pick<ArtistRecord, "name" | "slug">[];
  styles: string[];
  source: ProvenanceRecord;
};

export type AdminCatalogSnapshot = {
  venues: VenueRecord[];
  artists: ArtistRecord[];
  events: EventRecord[];
  sources: ProvenanceRecord[];
};

export type AdminCatalogEntity =
  | "artist"
  | "artistLink"
  | "event"
  | "venue"
  | "venueSignal";

export type CreateVenueInput = {
  citySlug: string;
  name: string;
  slug: string;
  neighborhood: string;
  address: string;
  capacity: number | null;
  source: ProvenanceInput;
};

export type UpdateVenueInput = {
  name: string;
  neighborhood: string;
  address: string;
  capacity: number | null;
  source: ProvenanceInput;
};

export type CreateArtistInput = {
  citySlug: string;
  name: string;
  slug: string;
  styles: string[];
  bio: string;
  showcase: boolean;
  source: ProvenanceInput;
};

export type UpdateArtistInput = {
  name: string;
  styles: string[];
  bio: string;
  showcase: boolean;
  source: ProvenanceInput;
};

export type CreateEventInput = {
  citySlug: string;
  title: string;
  slug: string;
  startsAt: string;
  venueSlug: string;
  artistSlugs: string[];
  styles: string[];
  source: ProvenanceInput;
};

export type UpdateEventInput = {
  title: string;
  startsAt: string;
  venueSlug: string;
  artistSlugs: string[];
  styles: string[];
  source: ProvenanceInput;
};

export type CreateArtistLinkInput = {
  artistSlug: string;
  kind: ArtistLinkKind;
  label: string;
  url: string;
  source: ProvenanceInput;
};

export type UpdateArtistLinkInput = {
  kind: ArtistLinkKind;
  label: string;
  url: string;
  source: ProvenanceInput;
};

export type CreateVenueSignalInput = {
  venueSlug: string;
  category: VenueSignalCategory;
  value: string;
  source: ProvenanceInput;
};

export type UpdateVenueSignalInput = {
  category: VenueSignalCategory;
  value: string;
  source: ProvenanceInput;
};

export const artistLinkKindOptions: readonly {
  value: ArtistLinkKind;
  label: string;
}[] = [
  { value: "official", label: "Official" },
  { value: "soundcloud", label: "SoundCloud" },
  { value: "bandcamp", label: "Bandcamp" },
  { value: "youtube", label: "YouTube" },
  { value: "resident-advisor", label: "Resident Advisor" },
];

export const venueSignalCategoryOptions: readonly {
  value: VenueSignalCategory;
  label: string;
}[] = [
  { value: "sound", label: "Sound" },
  { value: "crowd", label: "Crowd" },
  { value: "room", label: "Room" },
  { value: "door", label: "Door" },
  { value: "layout", label: "Layout" },
];
