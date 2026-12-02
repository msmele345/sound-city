# 01: Post-#31 public dashboard polish & warehouse favicon

**What to build:** Close the five small UX loose ends left after the public dashboard refresh so every public route behaves consistently and cleanly within the industrial-warehouse design system:

- Upcoming rows on **Saved** (`/saved`) expose the same **Attended** toggle (with pressed state and live status confirmation) as past saved rows and event feed rows, so listeners can mark tonight's saved event attended directly from their Saved list.
- Venue-level source links on **Venues** (`/venues`) render through the standard source trust line (formatted verification date, short readable site name, safe HTTP/HTTPS URL guard, and touch-sized link target) rather than raw unformatted source titles.
- Event titles inside **Next up** on **For You** (`/`) link out to each event's source page in a new tab (when the URL is a valid HTTP/HTTPS link), matching the clickable-title contract used on every other event row.
- The URL `?style=` filter is scoped strictly to **Events** (`/events`) and **Artists** (`/artists`), where the style filter control is visible: clicking **For You** (`/`) from a filtered view drops `?style=`, and the home view's **Artist Showcase** always renders the weekly feature rather than silently hiding it behind an invisible query parameter.
- A minimal industrial-warehouse app icon (cold concrete + sodium-vapor hazard amber) is served at the app root so browsers no longer log a `/favicon.ico` 404 console error.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Upcoming saved event rows on `/saved` render an **Attended** toggle button with `aria-pressed` state; activating it moves the event into the Attended state, clears it from Saved (matching existing personalization rules), and announces the action in the polite live status region.
- [ ] Each venue in the Venues directory displays its venue-level provenance using the shared source trust line format (`Verified <date> · <short site name>`), safely ignores non-HTTP URLs, and meets the 36px pointer / 44px touch target floor.
- [ ] Event titles in **Next up** on `/` render as external links (`target="_blank"`, `rel="noreferrer"`) to valid HTTP/HTTPS event source URLs and fall back to plain text when a source URL is invalid or absent.
- [ ] Navigating from a style-filtered `/events?style=...` or `/artists?style=...` route to **For You** (`/`) links to `/` without `?style=...`, and visiting `/?style=...` directly does not silently hide the weekly Artist Showcase on `/`.
- [ ] Navigation between `/events` and `/artists` continues to carry the active `?style=` query parameter cleanly.
- [ ] A warehouse-styled app icon is present so loading the public views produces zero missing-favicon 404 console errors.
- [ ] All behavior changes are covered by automated tests written test-first; test, typecheck, lint, and production build pass, with visual checks on desktop and phone widths.
