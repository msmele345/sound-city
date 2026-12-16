# 08: Converge payoff

**What to build:** Make the converge the peak of every look. Slice 7's checks found two problems in the same 16 bars:

- **The beams don't visibly meet.** Each head aims at the vanishing point, the wordmark's center. The crisp beam cores are kept out of the wordmark zone, and beams fade to a tint where the floor begins, so the meeting point is hidden. All that's left is the soft pool behind the wordmark, which peaks at about 0.02 to 0.03 against its 0.231 ceiling. The pool can't simply get brighter: the 4px step across the wordmark's edge into the floor already measures 0.0038 against its 0.004 limit at the converge.
- **The gutters empty as the room peaks.** At 1440×900 the gutter's mean luminance goes from 0.024 at bar 64 to 0.039 at bar 65, then falls to 0.012 by bar 66. The outer front beams sweep out through the gutters and then pan in, in about 1.5 s, once per look. It stays within the speed and flash guards, but it is the biggest swing on screen, and it dims the edges just as everything else builds. Two inward pulls overlap in those bars: the morph into the converge pose (outer heads lean in by 18°) and the converge weight starting to rise. Find which one empties the gutters before changing either.

The fix moves the meeting point up into the fly space and keeps the edges lit:

- **Meet in the open.** Aim the converge at a **converge point**: the wordmark's horizontal center, high enough in the fly space that the crossing is in the open zone, which has no ceiling. The beams cross there in plain view and carry on down, so their soft cones still pool on the wordmark under its ceiling. The point is computed in `room.ts` from the measured zones, like the vanishing point, and `convergedPan` aims at it.
- **Keep the gutters lit.** Use whichever is needed, cheapest first:
  - Stagger the converge so the inner heads gather first and the outer heads arrive last, so the outer beams leave the gutters gradually.
  - If that isn't enough, raise the battens' chase level over bars 64 to 80 so they carry the gutters while the beams gather.

  Both stay inside the batten luminance peak and every motion cap.

**Spec:** [Light Rig 2](../../light-rig-2-spec.md) (user stories 5, 7)

**Blocked by:** 07 (Final checks and docs)

**Status:** ready-for-agent

- [ ] `room.ts` gives a converge point at the wordmark's horizontal center, inside the fly space, at 1440×900, 1024×768, and 375×812. Tests prove it sits in the open zone and that the 4px fly-to-floor step below it stays within its limit (the point is high enough that its falloff ends above the floor).
- [ ] At converge weight 1, every lit hero head points at the converge point. At the converge peak (bar 72), a pinned capture shows the beams crossing in the fly space at every width, including the phone room's 8 heads.
- [ ] Below the crossing, the beams' soft cones still pool on the wordmark, and the wordmark stays at or under its ceiling. The pool is at least as bright as today's (about 0.02 to 0.03 peak).
- [ ] Before any change to the gutters, a pinned sweep over bars 62 to 74 names the cause of the gutter dip: the morph into the converge pose, the converge weight, or both. The PR reports the finding.
- [ ] Over bars 62 to 74, pinned every quarter bar at 1440×900 and 1024×768, the gutters' mean luminance stays within ±30% of its bar-62 level. It never has a pair of opposing changes, each at least 10% of the gutter's peak, inside 1 s. These are starting values and can be tuned. The PR shows the before and after series.
- [ ] Any per-head converge stagger is a pure function of head index and phrase time in `cues.ts`. The speed guard proves every head's blended pan and tilt stay at or under 12°/s against the room geometry at 1440×900, 1024×768, and 375×812, outer heads included.
- [ ] If battens lift during the converge, they stay at or under their luminance peak (0.19, shared with strips). The flash guard passes for every batten over the full 18-minute cycle at 60 Hz.
- [ ] Under reduce motion, the held converge pose shows the beams crossing at the converge point.
- [ ] The pixel check passes at every pin (each look at mid-hold, at its converge peak, and at the midpoint of its rolling dark change) at 1440×900, 1024×768, and 375×812, at the top of the page and scrolled into the feed, for both renderers. The wordmark-to-floor and fly-to-floor edge steps stay within 0.004.
- [ ] The spec (converge move, converge aim, What shipped), the glossary's **Converge** entry, and `docs/ux-redesign.md` invariant 6 say the beams meet above the wordmark and pool on it. Slice 05's open converge box is ticked or closed with a pointer to this ticket.
- [ ] Everything touched follows the design contract and the rig invariants: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, no rig color or glow on interface elements, and signal amber as the only interface accent.
- [ ] Behavior is built test-first through what a listener can perceive or do (no class-name or DOM-nesting assertions). Existing shell and view tests stay green; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1440×900, 1024×768, and 375×812 of each look's converge peak, bar 65 (the gutter dip today), and reduce motion, with a summary of what was checked at each width.
