# 04: Admin Shell for the existing routes

**What to build:** Give `/admin` and `/admin/sources` one shared shell. It has a compact "Sound City / Admin" masthead, a sticky nav that marks the current page, and a quiet link to the public dashboard. A skip link and heading focus on route changes match the public app. Each screen's oversized masthead and its click workaround go away. Each view keeps its own unlock form until ticket 05; the Review Queue nav item arrives in ticket 06.

**Spec:** [Admin UX Refresh](../../admin-ux-refresh-spec.md) (user stories 1, 2, 5, 6)

**Blocked by:** 01 (Promote shared warehouse primitives), 02 (Split Admin Catalog and extract the admin session), 03 (Split Source Targets into Review and Sources modules)

**Status:** ready-for-agent

- [ ] A shared admin layout wraps both existing routes, and existing links and bookmarks to them still work.
- [ ] The sticky primary nav links to Catalog and Sources and sets `aria-current="page"` on the current page only. Catalog is not marked current on `/admin/sources`.
- [ ] The masthead is compact and has a quiet link to `/`.
- [ ] A skip link targets the only `<main id="content">`, which is also present when a view is locked. The view's unlock form renders inside it.
- [ ] Changing admin routes moves focus to the new view's heading; the first page load does not move focus.
- [ ] Sticky navigation does not cover focused headings or skip-link targets.
- [ ] Tests for the old masthead's `pointer-events` class are replaced with tests of the navigation behavior.
- [ ] Everything touched follows the design contract: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, and press feedback under 200ms that is off under reduced motion.
- [ ] Behavior is built test-first through what a maintainer can perceive or do (no class-name or DOM-nesting assertions). Admin API route tests are untouched; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width.
