# 03a: Floor light falloff (fast follow to 03)

**What to build:** Make the floor read as a lit room going dark, not as a black slab with the light cut off around it. Ticket 03 caps the light behind the content column, but every check it adds only limits brightness from above. A renderer that leaves the floor as dark as the CSS still in ticket 01 passes all of them. A hard cap also draws shapes: where beams are brighter than the floor ceiling, the wordmark box shows as a lit rectangle with the beams cut off around it. That is the card the spec bans, made of light. This ticket makes the floor use its tint, makes the cap ease in, and gives the CSS still the same tint.

**Spec:** [Light Rig](../../light-rig-spec.md) (user stories 1, 3, 12; "Feather inward" under Zones and ceilings)

**Blocked by:** 03 (WebGL rig with brightness caps)

**Status:** ready-for-agent

- [ ] Light falls off smoothly into the floor. Next to the fly space and the gutters, the floor comes close to its ceiling. It fades toward the middle of the column and down the page. The ceiling stays 0.0083 everywhere in the floor, and the floor never goes darker than `--color-bg`.
- [ ] The cap eases in. A pure `softClampToCeiling` in `color.ts` leaves a color unchanged below a knee (starting value: 70% of the ceiling) and compresses it smoothly toward the ceiling above that knee. Vitest proves the output:
  - never exceeds the ceiling
  - keeps hue
  - never gets darker as the input gets brighter
  - has no jump at the knee
- [ ] The shader uses the soft clamp, and the feathers blend between zone ceilings instead of switching between them. Light crossing the wordmark box or the column's edge dims gradually. It is never cut along a straight line.
- [ ] The CSS still paints a floor tint as well, in the current look's haze color, with its maximum luminance computed with the clamp so it stays at or under the floor ceiling. The spec's Fallback bullet is updated, because the still no longer paints only open zones.
- [ ] The pixel check script from ticket 03 gains lower bounds and an edge check, for each look at mid-hold, at 1440×900, 1024×768, and 375×812, with WebGL on and with WebGL off:
  - The 32px band of floor next to the fly space has a median luminance of at least 50% of the way from `--color-bg` to the floor ceiling.
  - Along scanlines that cross each zone edge (fly space to floor, gutter to floor, wordmark to floor), no two pixels 4px apart differ by more than 0.004 in luminance.
  - The starting thresholds can be tuned in the PR. The checks must stay in the script.
- [ ] The PR shows the top of `/` in each look at 1024×768 and 375×812, and a crop around the wordmark. No lit rectangle, horizon line, or hard vertical edge is visible.
- [ ] Everything touched follows the design contract and the rig invariants: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, no rig color or glow on interface elements, and signal amber as the only interface accent.
- [ ] Behavior is built test-first through what a listener can perceive or do (no class-name or DOM-nesting assertions). Existing shell and view tests stay green; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width.
