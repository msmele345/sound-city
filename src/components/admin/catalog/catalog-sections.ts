export const catalogSectionParam = "section";

export const catalogSections = [
  { value: "all", label: "All" },
  { value: "venues", label: "Venues" },
  { value: "artists", label: "Artists" },
  { value: "events", label: "Events" },
  { value: "links", label: "Links" },
  { value: "signals", label: "Signals" },
  { value: "sources", label: "Sources" },
] as const;

export type CatalogSection = (typeof catalogSections)[number]["value"];

export type CatalogListSection = Exclude<CatalogSection, "all">;

export const catalogListSections = catalogSections
  .map(({ value }) => value)
  .filter((value): value is CatalogListSection => value !== "all");

export function parseCatalogSection(raw: string | null): CatalogSection {
  return catalogSections.find(({ value }) => value === raw)?.value ?? "all";
}
