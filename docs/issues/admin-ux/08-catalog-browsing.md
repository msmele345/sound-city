# 08: Catalog browsing: section filter, source links, and empty states

**What to build:** Make existing catalog records the main focus of `/admin`. The lists come before the create forms, and a URL-backed filter lets a maintainer view one section and bookmark it. Source links are readable, and empty sections say that there are no records yet. The create forms stay available below the lists until ticket 09 puts them behind disclosures.

**Spec:** [Admin UX Refresh](../../admin-ux-refresh-spec.md) (user stories 10, 11, 19, 21)

**Blocked by:** 04 (Admin Shell for the existing routes)

**Status:** ready-for-agent

- [x] Catalog lists appear near the top of the page, before the open create forms, on desktop and phone.
- [x] A shared segmented control offers All, Venues, Artists, Events, Links, Signals, and Sources. It fits at 375px without horizontal page scrolling.
- [x] The URL query string stores the selection, so it survives reloads and bookmarks. All is the default and removes the parameter; unknown values show All, and unrelated query parameters are kept.
- [x] The filter has the Suspense boundary needed for production builds.
- [x] Every record with provenance, and every Source Provenance entry, shows a readable source name and formatted verification date. Valid HTTP/HTTPS links open safely in a new tab; other values are plain text.
- [x] After loading succeeds, an empty section explains that there are no records of that type yet. This message does not appear while loading or after an error.
- [x] Every `aria-labelledby` points to a heading inside its section, and section index markers are unique and in order.
- [x] Everything touched follows the design contract: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, and press feedback under 200ms that is off under reduced motion.
- [x] Behavior is built test-first through what a maintainer can perceive or do (no class-name or DOM-nesting assertions). Admin API route tests are untouched; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width.
