# 06: Review Queue route, pending badge, and live counts

**What to build:** Give review work its own page at `/admin/review`. Refresh controls, runs, Source Health, and the review lanes move there with their current behavior, leaving `/admin/sources` with owners and targets only. The shell shows how many reviews are pending in the nav, along with live catalog, source, and review counts in the masthead.

**Spec:** [Admin UX Refresh](../../admin-ux-refresh-spec.md) (user stories 3, 4, 22, 35)

**Blocked by:** 05 (Shared secret gate and clear announcements)

**Status:** ready-for-agent

- [x] `/admin/review` has all the existing refresh, run history, Source Health, and review features. `/admin/sources` has only owner and target features, and neither route loses a feature.
- [x] The nav order is Catalog, Review Queue, Sources. Each item is marked current only on its own route, and focus moves to the Review Queue heading on navigation.
- [x] The Review Queue nav item shows the pending count on every admin route, and its accessible name makes the number's meaning clear.
- [x] The masthead shows total catalog records (venues, artists, events, artist links, and venue signals), enabled sources, and pending reviews. Source Provenance entries are not counted as records.
- [x] Counts are hidden while their data is loading or unavailable, so a failed load never appears as zero. A failure in one dataset does not block views that do not need it.
- [x] The shell and views share the same data without duplicate initial requests. Counts update after catalog, source, review, and refresh changes without a page reload.
- [x] Unlocking loads the counts, and locking clears them.
- [x] The `dev-static` production gate still applies on Sources.
- [x] Existing workflow tests move to the matching route, with the same behavior covered.
- [x] Everything touched follows the design contract: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, and press feedback under 200ms that is off under reduced motion.
- [x] Behavior is built test-first through what a maintainer can perceive or do (no class-name or DOM-nesting assertions). Admin API route tests are untouched; test, typecheck, lint, and production build pass.
- [x] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width. (Screenshots live in `docs/screenshots/admin-ux/06-review-queue-route/`; the summary is in the branch commit message.)
