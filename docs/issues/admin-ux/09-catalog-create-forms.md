# 09: Catalog Create disclosures

**What to build:** Put each Catalog create form behind a button that starts closed: New venue, New artist, New event, New artist link, and New venue signal. A successful save clears and closes the form; a failed save keeps everything the maintainer entered. This ticket also adds the shared form fields and disclosure that later admin tickets reuse.

**Spec:** [Admin UX Refresh](../../admin-ux-refresh-spec.md) (user stories 12, 13)

**Blocked by:** 05 (Shared secret gate and clear announcements)

**Status:** ready-for-agent

- [x] All five create forms start closed. Their buttons have clear names, expose `aria-expanded`, and work with a keyboard.
- [x] Shared components, introduced through these forms, cover text/number/date/date-time inputs, textareas, selects, source provenance fields, and disclosures. Labels and errors are accessible.
- [x] While a create request is in progress, its submit button shows a pending state and is disabled. Repeated clicks or pressing Enter send only one request.
- [x] After a successful create, the form resets and closes, focus returns to its button, the list updates, and the polite status announces the result.
- [x] If validation, the server, or the network fails, the form stays open with its inputs intact. The error is announced and the form can be submitted again.
- [x] If the record is created but reloading the list fails, the form still closes and the message makes clear that the record was saved, so the maintainer does not create it twice.
- [x] Closing a form without submitting keeps its unsaved inputs while the maintainer stays on Catalog.
- [x] All five create payloads keep their current fields and types.
- [x] Everything touched follows the design contract: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, and press feedback under 200ms that is off under reduced motion.
- [x] Behavior is built test-first through what a maintainer can perceive or do (no class-name or DOM-nesting assertions). Admin API route tests are untouched; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width.
