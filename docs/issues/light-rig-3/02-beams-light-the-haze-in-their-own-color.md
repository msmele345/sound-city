# 02: Beams light the haze in their own color

**What to build:** Make each hero beam read as a shaft of light, not a line. Today only a thin core of each beam, about 7px, carries the beam's color. The glow around it in the haze takes the room's haze color. In the one-color looks (Red room, Violet haze, Green rig) a beam is therefore a line the same color and width as a truss spine, and the room reads as a lit grid instead of a show. In Violet haze the beam is even dimmer than the haze.

Light each beam's haze glow in the beam's own color, strongest near the lamp and thinning along the throw, as the spec already describes ("Beams scatter more near the fixture and thin out along the throw"). The extra glow stays inside the fly space, so the gutters and the floor get no more light than today.

**Reference:** the parked prototype on `proto/rig-idle-looks` (commit `48d42d1`). It used a near-lamp gain of 6 on the beam's own color, falling by e every 0.35 of the throw, and kept the far scatter at the room haze's brightness in the beam's hue. Gains of 2 and 4 looked barely changed. A first version that also brightened the gutters failed 9 gutter steps, which is why the boost is limited to the fly space. Treat these as starting values.

**Spec:** [Light Rig 3](../../light-rig-3-spec.md), building on [Light Rig 2](../../light-rig-2-spec.md) (user stories 1, 2, 6, 7; Haze)

**Blocked by:** 01 (Play from a point in the show)

**Status:** ready-for-agent

- [ ] In Red room, Violet haze and Green rig, a pinned frame shows each lit beam as a glowing shaft clearly distinct from the truss spines, brightest near its lamp. Before-and-after stills at Red room bars 8 and 44, Violet haze bar 8, and Green rig bar 24 show it.
- [ ] In Violet haze the beams read as a different color from the haze.
- [ ] Cold, Cyan cut and Acid split keep their contrast: the beam cores stay the brightest part of each beam, and the fly space isn't washed out.
- [ ] The wordmark pool, the beams' fade to 2% behind the content column, the zone ceilings, the wash peak, and the render headroom are unchanged.
- [ ] The pixel check passes at every pin (each look at mid-hold, at its converge peak, and at the midpoint of its rolling dark change) at 1440×900, 1024×768, and 375×812, at the top of the page and scrolled into the feed, for both renderers. The gutter guard (`rig:gutter`) passes with no new failures.
- [ ] The renderer chunk stays within its 12 kB gzipped budget.
- [ ] Everything touched follows the design contract and the rig invariants: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, no rig color or glow on interface elements, and signal amber as the only interface accent.
- [ ] Behavior is built test-first through what a listener can perceive or do (no class-name or DOM-nesting assertions). Existing shell and view tests stay green; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1440×900, 1024×768, and 375×812 and a summary of what was checked at each width.
