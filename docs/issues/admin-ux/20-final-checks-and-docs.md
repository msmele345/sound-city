# 20: Final admin checks and docs

**What to build:** Check the finished admin area as a whole, fix any remaining design or accessibility problems, and update the docs for future maintainers. Earlier UI tickets already have to meet the design rules; this one catches anything they missed or that only shows up when the pieces are used together.

**Spec:** [Admin UX Refresh](../../admin-ux-refresh-spec.md) (user stories 45, 46)

**Blocked by:** 07 (Chicago event times in lists and forms), 11 (Venue and artist pickers), 12 (Style, kind, category, and showcase controls), 13 (Two-step inline delete), 16 (Review decisions), 17 (Source owner and target forms), 19 (Loading skeletons and Retry)

**Status:** ready-for-agent

- [x] All three routes are checked in a real browser at 1024×768 and 375×812. Checks include the locked, loading, empty, error, pending, open-form, and delete-confirmation states.
- [x] No admin text is below 12px. Faint text has at least 4.5:1 contrast on both background colors, and uppercase mono is used only for labels and data.
- [x] Every button, chip, segmented option, link-style action, and disclosure is at least 36px for a pointer and 44px for touch. Nothing causes horizontal page scrolling at 375px.
- [x] Press feedback uses only transform and opacity, takes less than 200ms, and is off under reduced motion.
- [x] A keyboard check of all three routes covers the skip link, heading focus, disclosures, pickers, unlock and Lock, and inline delete. Every section label and section index marker is valid and unique.
- [x] Admin views use the shared components. Unused monolith code, duplicate controls, class-name assertions, and `window.confirm` test mocks are gone.
- [x] The UX redesign contract covers the shared UI layer, the three admin routes, and the admin accessibility rules.
- [x] The Admin CRUD guide covers the three routes, create and edit disclosures, pickers, Chicago event times, and inline delete. References to admin routes in the manual refresh and Vercel preview docs are checked and corrected if needed.
- [x] Visual checks use an empty `DATABASE_URL` and never connect to production Neon.
- [x] Everything touched follows the design contract: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, and press feedback under 200ms that is off under reduced motion.
- [x] Behavior is built test-first through what a maintainer can perceive or do (no class-name or DOM-nesting assertions). Admin API route tests are untouched; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width.
