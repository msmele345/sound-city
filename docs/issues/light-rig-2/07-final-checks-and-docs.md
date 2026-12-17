# 07: Final checks and docs

**What to build:** Check the finished room as a whole and bring the docs in line with what shipped. Earlier tickets already have to meet the rig invariants. This one catches anything they missed, or anything that only shows up across a full 18-minute cycle, at every width, or when the pieces run together.

**Spec:** [Light Rig 2](../../light-rig-2-spec.md) (user stories 6, 7)

**Blocked by:** 06 (Phones and the M1 budget)

**Status:** in-review

- [x] The pixel check passes in every one of these states, with every zone at or under its ceiling and the floor's lower bounds and edge check still passing:
  - each look at mid-hold, at its converge peak, and at the midpoint of its rolling dark change
  - at the top of the page and scrolled into the feed
  - at 1440×900, 1024×768, and 375×812
- [x] A `screenshots:pr` shot list captures each look, a converge peak, a mid-roll frame, Lights off, and reduce motion at 1024×768 and 375×812.
- [ ] Someone watches a full 18-minute cycle in a real browser and sees no flashes, no cuts, no hard edge around the floor, and no amber anywhere in the room. Tune controls, Save, Dismiss, Attended, the Next up title links, the Calendar button and the venue and artist links on event rows (enhancements [02](../enhancments/02-add-to-calendar-ics-export.md) and [04](../enhancments/04-cross-link-venues-and-artists.md), shipped in #102), and the nav all work while the show runs. This watch also closes round one's watch check in [light rig 06](../light-rig/06-final-checks-and-docs.md).
- [ ] A keyboard and screen-reader pass on `/` finds the page reads as before, plus the Lights button. The rig is never announced or focusable.
- [x] The rig is checked with reduce motion on, Lights off, WebGL turned off, and a tab hidden and restored.
- [x] The UX redesign contract's rig section, the glossary (the updated Rig entry and the new room terms), and the spec match what shipped. The spec gains a closing "What shipped" note, as round one's has.
- [x] Everything touched follows the design contract and the rig invariants: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, no rig color or glow on interface elements, and signal amber as the only interface accent.
- [x] Behavior is built test-first through what a listener can perceive or do (no class-name or DOM-nesting assertions). Existing shell and view tests stay green; test, typecheck, lint, and production build pass.
- [x] The PR includes before-and-after screenshots at 1440×900, 1024×768, and 375×812 and a summary of what was checked at each width.
