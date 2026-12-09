# 15: Browse review lanes and history

**What to build:** Make it easy to browse the review queue and check the evidence before making a decision. Maintainers can filter by status in the URL, see progress in all five lanes, and open any item for its draft, field changes, and sources. Past decisions are easy to read. Existing review actions keep working until ticket 16 updates them.

**Spec:** [Admin UX Refresh](../../admin-ux-refresh-spec.md) (user stories 28, 29, 30, 34)

**Blocked by:** 06 (Review Queue route, pending badge, and live counts), 09 (Catalog Create disclosures)

**Status:** ready-for-agent

- [x] A shared segmented control offers Pending, Approved, Rejected, and All. The URL query string stores the selection, so it survives reloads and bookmarks.
- [x] Pending is the default and removes the parameter. Unknown values show Pending, unrelated query parameters are kept, and the filter has the Suspense boundary needed for production builds.
- [x] New event, Proposed update, Possible duplicate, Stale task, and Source health each show the number of items displayed and the total pending, whatever the filter. Empty lanes explain that no items match the current filter.
- [x] Each item has a named disclosure with `aria-expanded` that works with a keyboard. Long titles can be read in full, and tests for the old `truncate` class are replaced with behavior tests.
- [x] Opening an item shows its draft with readable labels, field changes when it has any, and its evidence. Approved and rejected items are read-only.
- [x] All evidence links are available. Valid HTTP/HTTPS links show short site names, make the full URL available on inspection, and open safely in a new tab. Other values are plain text, and missing evidence has a clear message.
- [x] History shows readable statuses, Chicago reviewed times, rejection reasons in body text, and published entity IDs in mono. Missing values do not leave empty labels.
- [x] Approve, accept selected, approve with edits, save draft, and reject all still work.
- [x] Everything touched follows the design contract: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, and press feedback under 200ms that is off under reduced motion.
- [x] Behavior is built test-first through what a maintainer can perceive or do (no class-name or DOM-nesting assertions). Admin API route tests are untouched; test, typecheck, lint, and production build pass.
- [x] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width.
