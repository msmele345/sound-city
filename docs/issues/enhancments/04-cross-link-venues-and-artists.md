# 04: Cross-link venues and artists from event rows

**What to build:** Turn venue names and artist names displayed on event rows into direct navigation links to their corresponding entries on **Venues** (`/venues`) and **Artists** (`/artists`), so a listener scanning **For You** or **Events** can jump straight to a venue's sound/crowd/door signals or sample an unfamiliar artist's listening links in one click. Target entries on **Venues** and **Artists** expose stable slug-based anchor IDs with proper scroll margin beneath the sticky navigation bar so landed targets are never obscured.

**Blocked by:** None (can start immediately). Build after or before 02, not alongside it: both add to the `EventRow` component.

**Unblocks:** the 12-minute watch check in [light rig 06](../light-rig/06-final-checks-and-docs.md), which still has to confirm the venue and artist links work while the For You light rig runs.

**Notes from the current code:**
- `slug` is already optional on an event's venue and artists (`src/components/dashboard/types.ts`), so the plain-text fallback is the real path for any record without one. Saved snapshots carry no slugs at all.
- Sections already clear the sticky nav with `scroll-mt-24`; reuse it on the new anchors.
- Feed title links measured 31–36px tall at 375px during the light rig 06 checks, below the 44px touch floor. New links on the same row must not repeat that.

**Status:** ready-for-agent

- [ ] Each venue entry on **Venues** (`/venues`) has a stable anchor ID derived from the venue slug (e.g., `venue-<slug>`) with scroll margin accounting for the sticky nav bar.
- [ ] Each artist entry on **Artists** (`/artists`) — both the weekly **Artist Showcase** and directory entries — has a stable anchor ID derived from the artist slug (e.g., `artist-<slug>`) with scroll margin accounting for the sticky nav bar.
- [ ] On **For You** and **Events** rows (`recommendation` and `feed` variants), venue names with a known slug link to `/venues#venue-<slug>` and artist names with a known slug link to `/artists#artist-<slug>` (falling back to plain text when a slug is absent, such as on saved snapshots).
- [ ] On the `compact` upcoming rows nested inside **Venues** entries, artist names with a known slug link to `/artists#artist-<slug>`; on those nested inside **Artists** entries, venue names link to `/venues#venue-<slug>`.
- [ ] Each new link meets the 36px pointer / 44px touch target floor at 375px.
- [ ] Cross-links stay visually quiet and scannable inside the warehouse design system (clear hover/focus-visible signal state, no extra badge chrome or competing colors) while remaining distinguishable from the primary event title link.
- [ ] Clicking an artist link from a style-filtered **Events** view lands on `/artists#artist-<slug>` cleanly without hiding the target artist behind an incompatible style filter.
- [ ] Component tests verify link targets, accessible names, fallback behavior when slugs are missing, and anchor IDs on Venues and Artists.
- [ ] Test, typecheck, lint, and production build pass, with desktop and phone visual verification (`npm run screenshots:pr`).
