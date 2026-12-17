# 03: Tilt the beams upstage

**What to build:** Make the tilt wave visibly move. Today each beam is aimed on screen by pan alone, and tilt only changes how fast the beam fades, so the tilt-wave cue is a still frame. It fills one 16-bar slot in every look, and Violet haze opens and closes on it, which makes its first and last 30 seconds the idlest stretch of the cycle.

Treat tilt as leaning the beam upstage, away from the listener. A head tilted past its row's resting tilt swings its beam toward the room's vanishing point, the same way the converge swings beams toward the converge point, with the converge applied on top. Because the swing starts only past the resting tilt (8° on the front row, 16° on the second), the fan, cross and rake look as they do today, and only the tilt wave swings. At a tilt-wave peak a beam swings about 60% of the way toward the vanishing point.

**Reference:** the parked prototype on `proto/rig-idle-looks` (commit `48d42d1`) shares one aiming function between the renderer and the speed guard. Its first version measured tilt from zero, so every beam always leaned toward the wordmark. That narrowed the fans, pulled beams off the gutters, and failed two floor-edge steps (Acid split 0.0052 and Green rig 0.0045 scrolled at 1440×900, against 0.004). It was then changed to measure from the resting tilt, and the rig tests passed. The pixel check and the stills were not rerun after that change.

**Spec:** [Light Rig 3](../../light-rig-3-spec.md), building on [Light Rig 2](../../light-rig-2-spec.md) (user stories 2, 7; Choreography: tilt wave)

**Blocked by:** 01 (Play from a point in the show)

**Status:** ready-for-agent

- [ ] Watched with `?rig-play=`, the tilt-wave slots in Violet haze (bars 0 to 16), Green rig (bars 16 to 32) and Cold (bars 16 to 32) show beams swinging toward the vanishing point and back as a wave across the heads.
- [ ] At or below its row's resting tilt, a head's beam points exactly where it does today. Pinned frames of the fan, cross and rake slots match today's.
- [ ] The converge still meets at the converge point at bar 72 in every look, and reduce motion still holds that pose.
- [ ] The speed guard computes each head's angle with the tilt swing and the converge both applied, sharing the renderer's aiming code, and proves it stays at or under 12°/s at 1440×900, 1024×768, and 375×812 over the full cycle.
- [ ] The pixel check passes at every pin at all three widths, top and scrolled, for both renderers, including the gutter-to-floor steps in Acid split and Green rig scrolled at 1440×900. The gutter guard has no new failures.
- [ ] Everything touched follows the design contract and the rig invariants: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, no rig color or glow on interface elements, and signal amber as the only interface accent.
- [ ] Behavior is built test-first through what a listener can perceive or do (no class-name or DOM-nesting assertions). Existing shell and view tests stay green; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots of each tilt-wave slot at 1440×900, 1024×768, and 375×812, and a summary of what was checked at each width.
