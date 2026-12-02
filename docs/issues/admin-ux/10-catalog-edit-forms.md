# 10: Catalog Edit disclosures

**What to build:** Bring the same form behavior to editing. Every venue, artist, event, artist link, and venue signal has an easy-to-tap Edit control that says whether it is open. Forms show when a save is in progress, confirm success, and keep the maintainer's changes if it fails.

**Spec:** [Admin UX Refresh](../../admin-ux-refresh-spec.md) (user story 20)

**Blocked by:** 09 (Catalog Create disclosures)

**Status:** ready-for-agent

- [ ] Every editable record uses the shared disclosure. Its Edit control names the record, exposes `aria-expanded`, and works with a keyboard.
- [ ] All five edit forms use the shared form fields and prefill the record's current values.
- [ ] Last verified shows the correct saved date for both date-only and timestamp values, without shifting the day.
- [ ] While a save is in progress, its submit button shows a pending state and is disabled. Repeated clicks or pressing Enter send only one request, and other records' buttons are not shown as pending.
- [ ] After a successful save, the editor closes, focus returns to its Edit control, the row updates, and the polite status announces the result. Reopening it shows the saved values.
- [ ] If validation, the server, or the network fails, the editor stays open with its changes intact. The error is announced and the form can be submitted again.
- [ ] If the change is saved but reloading the list fails, the message makes clear that the change was saved.
- [ ] Slugs still cannot be edited, and all five update payloads keep their current fields and types.
- [ ] Everything touched follows the design contract: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, and press feedback under 200ms that is off under reduced motion.
- [ ] Behavior is built test-first through what a maintainer can perceive or do (no class-name or DOM-nesting assertions). Admin API route tests are untouched; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width.
