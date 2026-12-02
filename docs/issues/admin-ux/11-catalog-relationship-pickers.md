# 11: Venue and artist pickers

**What to build:** Let maintainers choose existing venues and artists instead of typing slugs from memory. Events use both pickers on create and edit. New artist links use the artist picker, and new venue signals use the venue picker.

**API limit:** a link cannot move to another artist, and a signal cannot move to another venue. Their edit forms show the current artist or venue as read-only.

**Spec:** [Admin UX Refresh](../../admin-ux-refresh-spec.md) (user story 14)

**Blocked by:** 10 (Catalog Edit disclosures)

**Status:** ready-for-agent

- [ ] Event create and edit have a venue select and allow multiple artists, with options from the loaded catalog. Edit starts with the event's current venue and artists.
- [ ] New artist links have an artist picker, and new venue signals have a venue picker. Options show names, and requests still send the same slug fields and types.
- [ ] Link and signal edit forms show the related artist or venue as read-only, and their update requests do not include it.
- [ ] If the catalog has no venues or artists for a required choice, the form says what to create first and cannot be submitted. It does not fall back to typed slugs.
- [ ] New venues and artists appear in the pickers without a page reload.
- [ ] Existing artist order is kept when an event is saved without changing its artists. Required choices have clear validation errors.
- [ ] Pickers reset after a successful create and keep their selections after a failed create or edit.
- [ ] Pickers have accessible names and work with a keyboard, on touch screens, and with long option lists.
- [ ] Everything touched follows the design contract: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, and press feedback under 200ms that is off under reduced motion.
- [ ] Behavior is built test-first through what a maintainer can perceive or do (no class-name or DOM-nesting assertions). Admin API route tests are untouched; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width.
