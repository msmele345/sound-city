# 13: Two-step inline delete

**What to build:** Replace browser confirmation pop-ups with one shared inline control: **Delete**, then **Confirm delete** or **Cancel**. Use it for all five types of catalog record, plus source owners and source targets.

**Spec:** [Admin UX Refresh](../../admin-ux-refresh-spec.md) (user story 41)

**Blocked by:** 05 (Shared secret gate and clear announcements)

**Status:** done

- [x] No admin delete uses `window.confirm`.
- [x] Choosing Delete sends no request. It shows Confirm delete and Cancel in the same place, with accessible names that identify the record, and makes clear that deletion cannot be undone.
- [x] Opening the confirmation moves focus to Cancel. Cancel or Escape closes it and returns focus to Delete.
- [x] While a delete is in progress, its controls show a pending state and are disabled, so only one request is sent.
- [x] After a successful delete, the row disappears and the polite status names what was deleted. Focus moves to a sensible nearby control or section heading.
- [x] If a delete fails, the record stays and the error is announced, with focus still on that control. This includes the server's error when an owner still has targets.
- [x] If the record is deleted but reloading the list fails, the message makes clear that the record was deleted.
- [x] Tests cover confirm, cancel, Escape, keyboard focus, pending state, and failure. Catalog, owner, and target deletes are each covered.
- [x] Everything touched follows the design contract: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, and press feedback under 200ms that is off under reduced motion.
- [x] Behavior is built test-first through what a maintainer can perceive or do (no class-name or DOM-nesting assertions). Admin API route tests are untouched; test, typecheck, lint, and production build pass.
- [x] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width.
