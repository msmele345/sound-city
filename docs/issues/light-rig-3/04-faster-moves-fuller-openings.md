# 04: Faster moves, fuller openings

**What to build:** Give every look more energy within the motion caps. Today, outside the converge, heads average 0.2 to 1.8°/s against the 12°/s cap, and half of every 16-bar cue slot is an 8-bar morph that blends two moves and softens both. Only 8 of 16 heads are lit for bars 0 to 38 and 87 to 96 (49% of each look), and lenses sit at 19 to 65% of full early on.

- **Faster moves.** Run the fan and the cross about twice as fast, around 5°/s at their peak, and shorten morphs from 8 bars to 4. The spec rules out going faster than the caps, not using the room under them.
- **Fuller openings.** Open each look with 12 heads lit instead of 8, still joining and leaving on bar boundaries with a 2-bar fade, and raise the lenses' floor so the opening bars aren't half dark.

These are starting values and can be tuned freely as long as every guard passes.

**Spec:** [Light Rig 3](../../light-rig-3-spec.md), building on [Light Rig 2](../../light-rig-2-spec.md) (user stories 2, 4, 7; Cue list, Phrase arc). The spec's cue list (8-bar morphs) and phrase arc (8 to 16 heads) change with this ticket.

**Blocked by:** 03 (Tilt the beams upstage). Both spend the same 12°/s headroom and both move light through the gutters.

**Status:** in-review

- [x] Fan and cross peak at about twice today's pan speed, and the speed guard proves every head's blended pan and tilt stay at or under 12°/s at 1440×900, 1024×768, and 375×812 over the full cycle, converge and tilt swing included.
- [x] Each non-converge cue slot morphs over 4 bars on a cosine ease, starting and ending on bar boundaries; the converge still holds bars 64 to 80 (keeping its 8-bar morph alongside its 8-bar gather into bar 72 so outer beams don't reverse the 1024px gutters). The phrase-lock test proves it.
- [x] Each look opens with 12 hero heads lit at `lg` (6 on phones), rising to 16 (8) by the converge. Heads join and leave on bar boundaries with a 2-bar fade.
- [x] Lenses never fall below their new floor during a look's hold.
- [x] The flash guard passes for every fixture over the full 18-minute cycle at 60 Hz: no sample-to-sample change over 0.01, and no pair of opposing changes each at least 10% of peak inside 1 s.
- [x] The gutter guard (`rig:gutter`) has no new failures, and the pixel check passes at every pin at all three widths, top and scrolled, for both renderers.
- [x] The spec's cue list and phrase arc sections describe what shipped.
- [x] Behavior is built test-first through what a listener can perceive or do (no class-name or DOM-nesting assertions). Existing shell and view tests stay green; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1440×900, 1024×768, and 375×812 of each look at bar 8, and a summary of what was checked at each width.
