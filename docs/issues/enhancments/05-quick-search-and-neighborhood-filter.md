# 05: Quick search on Events and Venues

**What to build:** Add a lightweight, client-side filter input on **Events** (`/events`) and **Venues** (`/venues`) so listeners can instantly look up a specific DJ, party title, room, or Chicago neighborhood without waiting on network requests or scrolling the full list. The filter runs against the already-loaded catalog, composes with the active `?style=` and `?when=` filters on Events, includes an accessible clear action, and follows the industrial-warehouse form styling (square corners, structural rule borders, 12px+ label, body-size input text, touch-sized clear button).

**Blocked by:** None (can start immediately)

**Notes from the current code:** Events already stacks the style filter and the time-window segmented control (`?when=`, shipped in [03](03-events-time-window-filter.md)) above the feed, and the time window has its own empty state with a reset to **All**. Neighborhood matching happens through the text query; a separate neighborhood control is out of scope.

**Status:** ready-for-agent

- [ ] **Events** (`/events`) includes a labeled search input (e.g., "Filter events") that filters the visible feed case-insensitively across event title, artist names, venue name, and neighborhood, composing cleanly with the active `?style=` and `?when=` filters.
- [ ] **Venues** (`/venues`) includes a labeled search input (e.g., "Filter venues") that filters the venue directory case-insensitively across venue name, neighborhood, address, and venue signal text.
- [ ] When a query is non-empty, a touch-sized **Clear** button resets the query and returns focus to the input; pressing `Escape` while focused in the input also clears it.
- [ ] When no events or venues match the active query, a clear empty-state message reports zero matches for the query and offers a **Clear filter** action.
- [ ] On Events, the query and time-window empty states do not stack: when the time window alone already yields nothing, the existing time-window empty state shows; when the window has events but the query matches none, the query empty state shows, and it names the active window (e.g., "No matches for 'x' this weekend").
- [ ] At 375px the three filter controls (style, time window, search) still leave the first feed day visible in the first screen, with no horizontal scroll.
- [ ] Inputs and labels respect the 12px type floor, AA contrast, focus-visible hazard-amber ring, and 36px pointer / 44px touch target sizing, and cause zero additional network fetches.
- [ ] Component tests cover matching by title/artist/venue/neighborhood, composition with `?style=` and `?when=`, clearing via button and Escape, and both empty states.
- [ ] Test, typecheck, lint, and production build pass, with desktop and phone visual verification (`npm run screenshots:pr`).
