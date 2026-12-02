# 04: Cross-link venues and artists from event rows

**What to build:** Turn venue names and artist names displayed on event rows into direct navigation links to their corresponding entries on **Venues** (`/venues`) and **Artists** (`/artists`), so a listener scanning **For You** or **Events** can jump straight to a venue's sound/crowd/door signals or sample an unfamiliar artist's listening links in one click. Target entries on **Venues** and **Artists** expose stable slug-based anchor IDs with proper scroll margin beneath the sticky navigation bar so landed targets are never obscured.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Each venue entry on **Venues** (`/venues`) has a stable anchor ID derived from the venue slug (e.g., `venue-<slug>`) with scroll margin accounting for the sticky nav bar.
- [ ] Each artist entry on **Artists** (`/artists`) — both the weekly **Artist Showcase** and directory entries — has a stable anchor ID derived from the artist slug (e.g., `artist-<slug>`) with scroll margin accounting for the sticky nav bar.
- [ ] On **For You** and **Events** rows, venue names with a known slug link to `/venues#venue-<slug>` and artist names with a known slug link to `/artists#artist-<slug>` (falling back to plain text when a slug is absent, such as on legacy saved snapshots).
- [ ] Cross-links stay visually quiet and scannable inside the warehouse design system (clear hover/focus-visible signal state, no extra badge chrome or competing colors) while remaining distinguishable from the primary event title link.
- [ ] Clicking an artist link from a style-filtered **Events** view lands on `/artists#artist-<slug>` cleanly without hiding the target artist behind an incompatible style filter.
- [ ] Component tests verify link targets, accessible names, fallback behavior when slugs are missing, and anchor IDs on Venues and Artists.
- [ ] Test, typecheck, lint, and production build pass, with desktop and phone visual verification.
