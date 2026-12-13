# 02: Six looks and the rolling dark change

**What to build:** Give the room contrast and a real operator's color changes. Six looks each set a room color (haze and back wall) and fixture colors (slabs, battens, beams, lenses), and three of them cut beams in one color through a room in another. At the end of each look, the fixtures change color in a dark change that rolls from the front row to the back of the room, while the room's haze crossfades through neutral underneath. No color ever passes through signal amber.

**Spec:** [Light Rig 2](../../light-rig-2-spec.md) (user stories 3, 4, 7, 12)

**Blocked by:** 01 (The room)

**Status:** ready-for-agent

- [ ] The six looks (Red room, Cyan cut, Violet haze, Green rig, Acid split, Cold) exist as OKLCH data with the spec's starting values. Tests prove every color is inside the sRGB gamut and none has a hue from 39° to 89° at chroma 0.03 or more.
- [ ] The broadcast cycle is 18 minutes. Each look owns a 3-minute window (96 bars), the same time always gives the same state, and `t` and `t + 1080 s` match. `?rig-at=` still pins program time.
- [ ] Each look change happens in the last 8 bars (15 s) of its window:
  - each row's fixtures fade down over 2 bars, hold dark for half a bar, take the new look's colors at zero, and rise over 2 bars
  - each row starts half a bar after the row in front of it, so the change travels front to back
  - the whole roll ends inside the window
- [ ] Tests prove that a fixture's color changes only while its row is dark, and that at every sample each fixture shows the old look's color or the new one, never a blend.
- [ ] The room's haze and back wall crossfade over the same 8 bars through a neutral waypoint. A test samples 100 points along every pair of consecutive looks and finds none in the amber band.
- [ ] The flash guard samples the full 18-minute cycle at 60 Hz and passes for the slabs, the back wall, and every row's fixtures: no sample-to-sample change over 0.01, and no pair of opposing changes of at least 10% of peak inside any 1 s window.
- [ ] Under reduce motion, the look at mount time holds with no dark change.
- [ ] The CSS still paints all six looks' room colors plus a back-wall radial gradient. Its floor tint stays calibrated, and it draws no structure.
- [ ] The pixel check passes for each look at mid-hold and at the midpoint of each rolling dark change, at 1440×900, 1024×768, and 375×812.
- [ ] Everything touched follows the design contract and the rig invariants: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, no rig color or glow on interface elements, and signal amber as the only interface accent.
- [ ] Behavior is built test-first through what a listener can perceive or do (no class-name or DOM-nesting assertions). Existing shell and view tests stay green; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1440×900, 1024×768, and 375×812 and a summary of what was checked at each width.
