# 06: Final rig checks and docs

**What to build:** Check the finished rig as a whole and bring the docs in line with what shipped. Earlier tickets already have to meet the rig invariants. This one catches anything they missed, or anything that only shows up across a full cycle, at every width, or when the pieces run together.

**Spec:** [Light Rig](../../light-rig-spec.md) (user stories 3, 6)

**Blocked by:** 03a (Floor light falloff), 05 (Phones and performance budget)

**Status:** in-review

- [x] The pixel check passes in every one of these states, with every zone at or under its ceiling:
  - each look at mid-hold, and each pair of looks at mid-crossfade
  - at the top of the page and scrolled into the feed
  - at 1440×900, 1024×768, and 375×812
- [x] A `screenshots:pr` shot list captures each look, Lights off, and reduce motion at 1024×768 and 375×812.
- [ ] Someone watches a full 12-minute cycle in a real browser and sees no flashes, no cuts, and no hard edge around the floor. Tune controls, Save, Dismiss, Attended, the Next up title links, and the nav all work while the show runs. So do the Calendar button and the venue and artist links on event rows, from enhancements [02](../enhancments/02-add-to-calendar-ics-export.md) and [04](../enhancments/04-cross-link-venues-and-artists.md) (both shipped in #102). The round-one rig was replaced by the round-two room, so this watch is done as round two's 18-minute watch in [light rig 2 07](../light-rig-2/07-final-checks-and-docs.md). Tick this box when that one is ticked.
- [ ] A keyboard and screen-reader pass on `/` finds the page reads as before, plus the Lights button. The rig is never announced or focusable.
- [x] The rig is checked with reduce motion on, Lights off, WebGL turned off, and a tab hidden and restored.
- [x] The screenshot fixture doc explains `?rig-at=`. The UX redesign contract, the glossary, and the spec's phased delivery match what shipped.
- [x] Everything touched follows the design contract and the rig invariants: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, no rig color or glow on interface elements, and signal amber as the only interface accent.
- [x] Behavior is built test-first through what a listener can perceive or do (no class-name or DOM-nesting assertions). Existing shell and view tests stay green; test, typecheck, lint, and production build pass.
- [x] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width.
