# 07: Violet haze lights the LED wall

**What to build:** Light the LED wall in Violet haze, the idlest look today, so it becomes the look's centerpiece.

- **Content.** Soft bands across all four sections as one canvas, blending violet to magenta in linear light, with a cold-white crest on each band's leading edge. The bands drift one section width every 2 bars and change direction at the start of each 16-bar cue slot. Over bars 64 to 80 the content dims toward violet's dark end, so the converge crossing in front of it stays the brightest thing on screen. The content is a pure function of position along the wall and show time, in a new `led-wall` module added to the ESLint restricted-imports rule, and never sweeps hue.
- **Dot grid.** Round LED points on a 6 CSS px pitch with about 60% coverage, fading with depth.
- **Brightness.** The wall has its own peak, separate from the strips' and battens', starting at 0.19 with the crest capped at 0.3. The PR raises it in steps (0.19, 0.25, 0.3, 0.4) against the pixel check and the gutter guard and records the highest value that passes, so it can be raised later by changing one number.
- **Look changes.** The wall lights up with row 1 in the rolling dark change into Violet haze, and goes dark with it on the way out, at zero intensity.
- **Reduce motion.** The bands freeze on a fixed frame from the middle of the hold, at full level, with a crest in view away from the converge point.

**Spec:** [Light Rig 3](../../light-rig-3-spec.md) (user stories 4, 5, 7, 8; The LED wall, Testing Decisions)

**Blocked by:** 06 (The dark LED wall), 02 (Beams light the haze in their own color)

**Status:** ready-for-agent

- [ ] In Violet haze, pinned frames show bands crossing all four sections as one canvas, violet to magenta with a cold-white crest, behind a visible dot grid. In the other five looks the wall stays dark.
- [ ] Watched with `?rig-play=`, the bands drift one section width every 2 bars and change direction at each cue slot boundary.
- [ ] Over bars 64 to 80 the content dims toward violet's dark end, and at bar 72 the beams' crossing is brighter than the content behind it.
- [ ] The flash guard samples the content function at 8 columns per section (32 cells) over the full 18-minute cycle at 60 Hz and passes: no step over 0.01 per sample, no pair of opposing changes each at least 10% of peak inside 1 s.
- [ ] The wall's content changes color only while row 1 is dark in the rolling dark change.
- [ ] Violet, magenta and cold white, and every pair that can share the screen with them in Violet haze and across its changes, pass the gamut, amber and pair tests.
- [ ] A pinned browser check samples wall pixels in Violet haze and matches them with the content function.
- [ ] The wall never exceeds its own peak (0.19 at launch, crest at most 0.3), proven by a renderer test. The PR records the highest peak that passes the pixel check and the gutter guard.
- [ ] Under reduce motion, Violet haze shows the same frozen lit frame on every visit, with the beams holding the converge pose in front of it.
- [ ] The pixel check passes at every pin at all three widths, top and scrolled, for both renderers. The gutter guard has no new failures. `rig:budget` passes against 13 kB.
- [ ] Everything touched follows the design contract and the rig invariants: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, no rig color or glow on interface elements, and signal amber as the only interface accent.
- [ ] Behavior is built test-first through what a listener can perceive or do (no class-name or DOM-nesting assertions). Existing shell and view tests stay green; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1440×900, 1024×768, and 375×812 of Violet haze at bars 8, 40 and 72, its rolling dark change in and out, and reduce motion, with a summary of what was checked at each width.
