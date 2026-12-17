# 06: The dark LED wall

**What to build:** Hang the LED wall in the room: four sections from truss row 1, facing the listener, dark in every look. This ticket proves the placement, the way the wall hides the room behind it, and the converge crossing in front of a black slab, before any content exists. Violet haze lights the wall in 07.

- **Placement.** Four 2:1 landscape sections at row 1's depth, evenly spaced with gaps of about a third of a section's width, centered on row 1. About 190×95 at 1440×900 and 150×75 at 1024×768, hanging just below row 1's hero heads and ending above the fly space's feather into the floor. No sections on phones.
- **Dark face.** Near the page background, hiding the truss, strips and lenses behind it. A 1 to 2px edge catches the room's haze color at a low level and fades with depth like the truss. Hero beams and their glow draw in front.
- **Lights off.** Faces stay dark; the edge shows under the 15% cold-white work light, like the truss.
- **Budget.** The renderer chunk's budget rises from 12 kB to 13 kB gzipped, with the reason recorded (see the spec's Budgets section).

**Spec:** [Light Rig 3](../../light-rig-3-spec.md) (user stories 4, 5, 6, 7, 9; The LED wall, Budgets, Glossary)

**Blocked by:** 01 (Play from a point in the show)

**Status:** ready-for-agent

- [ ] `room.ts` gives four sections at 1440×900 and 1024×768 and none at 375×812. Tests prove they are equal 2:1 rectangles, evenly spaced, centered on row 1, inside the open fly space, and ending above the feather.
- [ ] In every look, pinned frames show four black sections hiding the structure and lenses behind them, each with a faint edge in the room's haze color, fading with depth.
- [ ] Hero beams and their glow draw in front of the sections. At each look's converge peak (bar 72) the beams cross in front of a dark section at 1440×900.
- [ ] Through every rolling dark change the sections stay dark and their edge dims and returns with row 1.
- [ ] With Lights off, the edges show under the work light and the faces stay dark. The phone room and the CSS still are unchanged.
- [ ] The flash guard covers the edge's level per row over the full 18-minute cycle at 60 Hz and passes.
- [ ] The pixel check passes at every pin (each look at mid-hold, at its converge peak, and at the midpoint of its rolling dark change) at 1440×900, 1024×768, and 375×812, at the top of the page and scrolled into the feed, for both renderers. The gutter guard has no new failures.
- [ ] `rig:budget` checks against 13 kB and passes. The spec's Budgets section, `docs/ux-redesign.md` invariant 7, and the budget plan record the new number and why.
- [ ] `GLOSSARY.md` gains **LED wall** and **Section**, with the _Avoid_ list from the spec. `docs/ux-redesign.md`'s rig section mentions the LED wall.
- [ ] Everything touched follows the design contract and the rig invariants: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, no rig color or glow on interface elements, and signal amber as the only interface accent.
- [ ] Behavior is built test-first through what a listener can perceive or do (no class-name or DOM-nesting assertions). Existing shell and view tests stay green; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1440×900, 1024×768, and 375×812 of each look at mid-hold and at its converge peak, plus Lights off, with a summary of what was checked at each width.
