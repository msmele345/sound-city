# 05: A white fan in Green rig

**What to build:** Give Green rig the contrast that makes Cold and Cyan cut feel alive: white light cutting through the room's color. The front row of hero heads keeps its green beams, and the second row throws cold-white beams over them. It's a fixture color, so it changes only at zero intensity in the rolling dark change, like every other fixture color. Red room stays one color as its identity, and Violet haze is left for the screens work.

**Reference:** the parked prototype on `proto/rig-idle-looks` (commit `48d42d1`) adds an optional second-row beam color to a look, set only on Green rig, and carries it through the show, still and house states. Every gamut, amber and color-pair test passed with it. It found three problems to solve here:
- At the converge peak the wordmark-to-floor edge step reached 0.0041 against its 0.004 limit (0.00394 without the white row).
- At the converge peak the outer white beams leave grey haze down both gutters.
- Early in the look only 4 white beams are lit, and they stop well short of the content.

**Spec:** [Light Rig 3](../../light-rig-3-spec.md), building on [Light Rig 2](../../light-rig-2-spec.md) (user stories 3, 7; Looks). The Looks table gains the second-row beam color for Green rig.

**Blocked by:** 02 (Beams light the haze in their own color). The white fan is judged with beams lighting their own haze.

**Status:** ready-for-agent

- [ ] In Green rig, the second row's hero beams are cold white and the front row's are green, at every point in the look, in reduce motion, and in the CSS still where beams appear.
- [ ] Every row's beam color changes only while that row's level is 0 in the rolling dark change into and out of Green rig.
- [ ] The amber, gamut and pair tests cover the new color: every pair of colors that can share the screen, within Green rig and across its changes into and out of Acid split and Violet haze, stays out of the amber band at every additive ratio.
- [ ] At the converge peak the wordmark-to-floor edge step stays within 0.004 at every width, and the gutters show no grey haze from the white beams.
- [ ] The pixel check passes at every pin at all three widths, top and scrolled, for both renderers. The gutter guard has no new failures.
- [ ] On phones, which draw only the front row, Green rig looks as it does today.
- [ ] Everything touched follows the design contract and the rig invariants: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, no rig color or glow on interface elements, and signal amber as the only interface accent.
- [ ] Behavior is built test-first through what a listener can perceive or do (no class-name or DOM-nesting assertions). Existing shell and view tests stay green; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1440×900, 1024×768, and 375×812 of Green rig at bars 8, 24 and 72, and a summary of what was checked at each width.
