# 18: Source target directory

**What to build:** Make the Targets by Owner directory easy to check at a glance. Each target shows a clean link and its settings, health, and counts in a readable layout. **Enable** and **Disable** are clear actions, and failing sources stand out without adding another accent color.

**Spec:** [Admin UX Refresh](../../admin-ux-refresh-spec.md) (user stories 38, 39, 40)

**Blocked by:** 06 (Review Queue route, pending badge, and live counts)

**Status:** ready-for-agent

- [ ] Targets stay grouped by owner, with readable owner types and correct target counts. There are clear messages when there are no owners or an owner has no targets.
- [ ] Valid HTTP/HTTPS target URLs are cleanly formatted links that open safely in a new tab, with the full URL available on inspection. Other values are plain text.
- [ ] Each target shows its parser strategy, trust level, cadence, health, enabled state, and failure, rejection, and duplicate counts in a labeled spec-sheet layout. Custom cadences are shown as saved.
- [ ] Each target has an Enable or Disable button whose accessible name identifies the target. While its request is in progress, the button shows a pending state and is disabled, so only one request is sent.
- [ ] After a successful change, the target and the masthead's enabled count update and the polite status announces the result. If the change fails, the previous state stays and the error is announced.
- [ ] If the change succeeds but reloading fails, the message makes clear that it was saved, and the same change cannot be sent again by mistake.
- [ ] Health warnings use a high-contrast callout with sentence-case text and no second accent color. They are regular text rather than live regions, so loading the page does not announce every warning.
- [ ] Every section label points to a real heading, and section index markers on Sources are unique and in order.
- [ ] Everything touched follows the design contract: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, and press feedback under 200ms that is off under reduced motion.
- [ ] Behavior is built test-first through what a maintainer can perceive or do (no class-name or DOM-nesting assertions). Admin API route tests are untouched; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width.
