# 05: Quick search and neighborhood filter on Events and Venues

**What to build:** Add a lightweight, client-side filter input on **Events** (`/events`) and **Venues** (`/venues`) so listeners can instantly look up a specific DJ, party title, room, or Chicago neighborhood without waiting on network requests or scrolling the full list. The filter runs against the already-loaded catalog, composes with active style and time-window filters on Events, includes an accessible clear action, and follows the industrial-warehouse form styling (square corners, structural rule borders, 12px+ label, body-size input text, touch-sized clear button).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] **Events** (`/events`) includes a labeled search input (e.g., "Filter events") that filters the visible feed case-insensitively across event title, artist names, venue name, and neighborhood, composing cleanly with the active style filter (and time-window filter if present).
- [ ] **Venues** (`/venues`) includes a labeled search input (e.g., "Filter venues") that filters the venue directory case-insensitively across venue name, neighborhood, address, and venue signal text.
- [ ] When a query is non-empty, a touch-sized **Clear** button resets the query and returns focus to the input; pressing `Escape` while focused in the input also clears it.
- [ ] When no events or venues match the active query, a clear empty-state message reports zero matches for the query and offers a **Clear filter** action.
- [ ] Inputs and labels respect the 12px type floor, AA contrast, focus-visible hazard-amber ring, and 36px pointer / 44px touch target sizing, and cause zero additional network fetches.
- [ ] Component tests cover matching by title/artist/venue/neighborhood, composition with style filtering, clearing via button and Escape, and empty-match feedback.
- [ ] Test, typecheck, lint, and production build pass, with desktop and phone visual verification.
