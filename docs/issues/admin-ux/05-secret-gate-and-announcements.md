# 05: Shared secret gate and clear announcements

**What to build:** Put access and feedback in the Admin Shell. A maintainer unlocks once for every admin route and can lock the session from the footer. Routine updates use one polite status region, and failures use an assertive alert. All messages use plain wording instead of internal names and typos such as "artistLink saved" or "Review item rejectd".

**Spec:** [Admin UX Refresh](../../admin-ux-refresh-spec.md) (user stories 7, 8, 9, 42)

**Blocked by:** 04 (Admin Shell for the existing routes)

**Status:** ready-for-agent

- [ ] After a maintainer unlocks one admin route, the others stay unlocked for that browser session. The existing storage key and secret header do not change.
- [ ] A 401 from any admin read or change shows one shared unlock form inside `<main id="content">`. A successful unlock loads the current view automatically.
- [ ] The unlock form requires a secret and is disabled while it is being checked. A wrong secret shows an error and leaves the form ready to try again.
- [ ] When a secret is stored, the footer shows a quiet **Lock** button. It clears the stored secret and loaded admin data, then loads again without a secret: protected deployments show the unlock form, and unprotected ones load normally.
- [ ] Reloading with a stored secret causes no hydration mismatch.
- [ ] The shell has one polite `status` region for progress and success, and one assertive `alert` region for action failures, including 401 and 409. Nothing is announced in both.
- [ ] Create, update, and delete messages name the record and action, such as "Venue saved", "Artist link deleted", and "Source target saved". Deletes never say "saved".
- [ ] Review messages include "Approving review item", "Review item approved", and "Review item rejected". Refresh messages use readable results: "Refresh succeeded" for success, suitable wording for `partial` and `skipped`, and an error for `failed`.
- [ ] A new action clears the previous error, and changing routes clears old messages.
- [ ] The shared button has a clear disabled style that meets the design contract, ready for later pending states.
- [ ] Everything touched follows the design contract: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, and press feedback under 200ms that is off under reduced motion.
- [ ] Behavior is built test-first through what a maintainer can perceive or do (no class-name or DOM-nesting assertions). Admin API route tests are untouched; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width.
