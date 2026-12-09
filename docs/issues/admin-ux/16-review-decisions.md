# 16: Review decisions

**What to build:** Make each review decision clear and safe. A maintainer can choose exactly which field changes to accept, edit a draft before publishing, or reject an item with a reason. Buttons show when an action is in progress and prevent duplicate or conflicting requests.

**Spec:** [Admin UX Refresh](../../admin-ux-refresh-spec.md) (user stories 31, 32, 33)

**Blocked by:** 15 (Browse review lanes and history)

**Status:** ready-for-agent

- [x] Each proposed field change is a chip that remains a checkbox for assistive technology and clearly shows its current and proposed values. Empty, list, and object values are readable.
- [x] Accept selected shows the number of chosen fields and is disabled at zero. It sends only those fields as `acceptedFields`.
- [x] Draft fields have readable labels, and Save draft and Approve with edits both use the current form values. Field keys and existing list values keep their current request format.
- [x] Draft date-times keep their stored value and timezone unless the maintainer changes them.
- [x] Reject opens an inline form with a required reason, optional notes, and Confirm and Cancel buttons. A reason containing only spaces is not accepted. Focus moves to the reason field on open and returns to Reject on cancel.
- [x] While an item's action is in progress, its button shows a pending state and all of that item's decision and draft-save buttons are disabled. Only one request is sent, and other items can still be reviewed.
- [x] If an action fails, draft edits, selected fields, and rejection text are kept. The error is announced and the action can be tried again.
- [x] After an item is approved or rejected, the lane, pending badge, and masthead count update. If the item leaves the current filter, focus moves to a nearby item or the lane heading.
- [x] If an action succeeds but reloading fails, the message makes clear that the action was saved, and it cannot be sent again by mistake.
- [x] Tests cover the request and result for approve, accept selected, save draft, approve with edits, and reject.
- [x] Everything touched follows the design contract: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, and press feedback under 200ms that is off under reduced motion.
- [x] Behavior is built test-first through what a maintainer can perceive or do (no class-name or DOM-nesting assertions). Admin API route tests are untouched; test, typecheck, lint, and production build pass.
- [x] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width.
