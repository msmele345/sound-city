# 19: Loading skeletons and Retry

**What to build:** Make loading and recovery predictable across Catalog, Review Queue, and Sources. Skeletons match the finished layouts, and each region handles its own data. If a request fails, the maintainer can retry it without reloading the page or losing the regions that still work.

**Spec:** [Admin UX Refresh](../../admin-ux-refresh-spec.md) (user stories 43, 44)

**Blocked by:** 08 (Catalog browsing: section filter, source links, and empty states), 14 (Refresh runs and Source Health), 15 (Browse review lanes and history), 18 (Source target directory)

**Status:** ready-for-agent

- [ ] Catalog, Review Queue, and Sources show skeleton rows that match their final layouts, with a screen-reader loading status. Empty messages appear only after a successful load.
- [ ] Catalog, source, and refresh data each have their own loading, ready, and error states. A failure in one does not hide regions that use another.
- [ ] If an initial load fails for any reason other than a 401, including a network error, the affected region shows a clear error and a Retry button. Retry runs only the failed request.
- [ ] Retry shows that it is loading and cannot be clicked twice. After it succeeds, the region and any related masthead or nav counts update, and focus moves to a sensible place.
- [ ] If Review Queue's refresh data loads but source data fails, runs and lanes still work. Source names use their fallback, and coverage shows "—" with a Retry for source data.
- [ ] A 401 opens the shared unlock form instead of a Retry error. Unlocking loads the data again.
- [ ] Each load failure is announced once, by its region and not again by the shell. If several regions need the same failed request, it has one announcement and one Retry.
- [ ] If a reload fails after a change, the last loaded data stays visible. The saved message from that change still appears and is not replaced by a loading error.
- [ ] Tests cover loading, Retry, and 401 for all three datasets, plus one request failing while another succeeds.
- [ ] Everything touched follows the design contract: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, and press feedback under 200ms that is off under reduced motion.
- [ ] Behavior is built test-first through what a maintainer can perceive or do (no class-name or DOM-nesting assertions). Admin API route tests are untouched; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width.
