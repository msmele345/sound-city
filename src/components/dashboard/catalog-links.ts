function normalizeSlug(slug: string | null | undefined): string | null {
  const trimmed = slug?.trim();
  return trimmed ? trimmed : null;
}

export function venueAnchorId(slug: string | null | undefined): string | undefined {
  const normalized = normalizeSlug(slug);
  return normalized ? `venue-${normalized}` : undefined;
}

export function venueHref(slug: string | null | undefined): string | null {
  const id = venueAnchorId(slug);
  return id ? `/venues#${id}` : null;
}

export function artistAnchorId(slug: string | null | undefined): string | undefined {
  const normalized = normalizeSlug(slug);
  return normalized ? `artist-${normalized}` : undefined;
}

export function artistHref(slug: string | null | undefined): string | null {
  const id = artistAnchorId(slug);
  return id ? `/artists#${id}` : null;
}
