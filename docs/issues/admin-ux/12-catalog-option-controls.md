# 12: Style, kind, category, and showcase controls

**What to build:** Replace typed styles, small dropdowns, and the default showcase checkbox with the shared warehouse controls on both create and edit. Maintainers can choose known Chicago styles with chips and still keep or add custom ones.

**Spec:** [Admin UX Refresh](../../admin-ux-refresh-spec.md) (user stories 15, 16, 17)

**Blocked by:** 10 (Catalog Edit disclosures)

**Status:** ready-for-agent

- [ ] Artist and event forms show the shared Chicago styles as chips and have a way to add or remove custom styles.
- [ ] Editing keeps existing custom styles unless the maintainer removes them. Duplicate styles are not sent, and saving without changing styles sends the original values in their original order.
- [ ] Artist link kind (official, SoundCloud, Bandcamp, YouTube, Resident Advisor) and venue signal category (sound, crowd, room, door, layout) use segmented controls with readable labels. Requests send the existing values.
- [ ] Showcase artist looks like a warehouse chip, remains a checkbox for assistive technology, and still sends a boolean.
- [ ] When several forms are open, each control group works independently and has unique label IDs.
- [ ] Controls reset after a successful create and keep their selections after a failed create or edit.
- [ ] All control groups fit at 375px without horizontal page scrolling.
- [ ] Everything touched follows the design contract: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, and press feedback under 200ms that is off under reduced motion.
- [ ] Behavior is built test-first through what a maintainer can perceive or do (no class-name or DOM-nesting assertions). Admin API route tests are untouched; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width.
