# 02b: Lit truss replaces the slabs

**What to build:** Make the ceiling look like a real warehouse rig. The angular slabs floating between the front rows are gone. In their place, every truss row carries an LED **strip** along its lower chord, lit in the look's strip color. The strips run past both screen edges with the rows, fade into the haze with depth, and go dark row by row in the rolling dark change, so the change can be seen travelling down the lit truss. Spines stay unlit steel. Ticket 03's hero heads then hang from truss that already reads as a venue.

**Spec:** [Light Rig 2](../../light-rig-2-spec.md) (user stories 1, 4, 9)

**Blocked by:** 02 (Six looks and the rolling dark change)

**Status:** ready-for-agent

- [ ] The slabs are gone: `room.ts` has no slab geometry, and the renderer has no slab uniforms, slab loop, or slab occlusion of the truss. No rig code or rig test names slabs.
- [ ] Every truss row carries a strip along its lower chord: 6 at `lg` and up, 4 below. Each strip runs the full length of its row, past both screen edges on the front rows, and fades toward the room's haze color with depth. Spines carry no strip.
- [ ] Each look sets a strip color: `strips` replaces `slabs` in `FixtureColors`, with the spec's starting values. The existing tests still prove every color is inside the sRGB gamut, clear of the amber band, and clear of it in every additive mix within a look and across a change.
- [ ] Each row's strip dims with its row's level in the rolling dark change and takes the new look's color only while its row is dark. The strips keep the slabs' 16-bar breath.
- [ ] Strips share the battens' luminance peak (0.19). A test through the renderer proves Green rig's green strips light no harder than Red room's red ones.
- [ ] The flash guard samples the full 18-minute cycle at 60 Hz and passes for each row's strip.
- [ ] House lights turn the strips off and show the truss rows and spines at 15% in cold white, fading with depth. Reduce motion shows the strips lit and still.
- [ ] The CSS still is unchanged: it draws no structure.
- [ ] The pixel check passes for each look at mid-hold and at the midpoint of each rolling dark change, at 1440×900, 1024×768, and 375×812.
- [ ] Everything touched follows the design contract and the rig invariants: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, no rig color or glow on interface elements, and signal amber as the only interface accent.
- [ ] Behavior is built test-first through what a listener can perceive or do (no class-name or DOM-nesting assertions). Existing shell and view tests stay green; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1440×900, 1024×768, and 375×812 and a summary of what was checked at each width.
