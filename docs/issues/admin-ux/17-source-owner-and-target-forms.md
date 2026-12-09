# 17: Source owner and target forms

**What to build:** Keep the source directory in view by putting the create owner and create target forms behind buttons that start closed. Target create and edit forms use clear, touch-friendly controls, and new targets get an Enabled chip. Enable/Disable on existing targets belongs to ticket 18.

**Spec:** [Admin UX Refresh](../../admin-ux-refresh-spec.md) (user stories 36, 37, 38)

**Blocked by:** 06 (Review Queue route, pending badge, and live counts), 09 (Catalog Create disclosures)

**Status:** ready-for-agent

- [x] Create source owner and Create source target start closed and use the shared disclosure. When there are no owners, opening Create source target explains that an owner is needed first.
- [x] Once an owner is created, the target form becomes available without a page reload.
- [x] Target edit uses the shared disclosure and form fields, with the current values filled in.
- [x] Trust level and refresh cadence use segmented controls on create and edit. Health status also uses one on edit, while new targets still start as `healthy`.
- [x] Refresh cadence offers manual and daily, with daily as the create default. If an existing target has another value, the form shows it as an extra option and keeps it unless the maintainer changes it.
- [x] Source type and parser strategy use readable labels but send the same values. `dev-static` is not offered in production, unless it is already the edited target's current parser.
- [x] Enabled on the create form looks like a warehouse chip, remains a checkbox for assistive technology, starts on, and still sends a boolean.
- [x] While a save is in progress, its submit button shows a pending state and is disabled, so only one request is sent. A successful create resets and closes the form, and a successful edit closes the editor. Both return focus to their disclosure button and announce the result.
- [x] Failed saves keep the form open with its inputs intact and announce the error. If a save succeeds but reloading fails, the message makes clear that it was saved.
- [x] When several forms are open, each control group works independently and has unique label IDs. Payload fields and types do not change.
- [x] Everything touched follows the design contract: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, and press feedback under 200ms that is off under reduced motion.
- [x] Behavior is built test-first through what a maintainer can perceive or do (no class-name or DOM-nesting assertions). Admin API route tests are untouched; test, typecheck, lint, and production build pass.
- [x] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width.
