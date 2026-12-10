# 03: WebGL rig with brightness caps

**What to build:** Draw the rig on the GPU. A lazily loaded WebGL2 renderer draws the overhead frame, edge LED bars, beam fans, and haze in the current look, still without motion. Light is vivid in the fly space, behind the wordmark, and in the gutters. Behind everything else it is capped to a dark floor, so no text or control loses contrast. The CSS still from ticket 01 stays as the fallback.

**Spec:** [Light Rig](../../light-rig-spec.md) (user stories 1, 3, 12)

**Blocked by:** 01 (Still rig on For You)

**Status:** ready-for-agent

- [ ] The renderer loads with a dynamic import after mount, so first paint and the other views pay nothing for it. It adds no runtime dependency and renders at half the device pixel ratio.
- [ ] It draws all four fixtures in the current look's colors:
  - the frame: 3 to 4 stacked, edge-lit rectangles in perspective, in cold white
  - the edge bars: one per ~48px of gutter, at most 4 per side, none below `lg`
  - the beams: 6 to 8 per side, crossing in a V
  - the haze: visible only where a beam lights it
- [ ] The renderer draws whatever rig state the show program gives it, as the still does, so house lights from ticket 02 look right in both.
- [ ] Zones: the fly space and the gutters are open, the wordmark and the hazard stripe each have their own zone, and everything else inside the content column is floor. The renderer measures the zones every frame, so they follow scrolling and the masthead's rise.
- [ ] Each ceiling is 90% of the limit computed from the theme tokens:
  - floor 0.0083, for faint text at 4.5:1
  - wordmark 0.231, for the wordmark at 3:1
  - stripe 0.110, for the signal stripe at 3:1
- [ ] A test parses the theme tokens and checks that the ceilings' copy of them matches, then checks every contrast listed above. Another test checks that clamping a color to a ceiling never exceeds the ceiling and keeps the color's hue.
- [ ] The shader holds every pixel at or under the ceiling of the strictest zone containing it. Soft edges fall inside the brighter zone, so the floor reads as light falling off, not as a panel with hard edges.
- [ ] A local Playwright script pins each look, hides interface text without changing layout, and checks that the brightest pixel in every zone is at or under that zone's ceiling at 1440×900, 1024×768, and 375×812. It passes for all four looks.
- [ ] If WebGL2 is missing, the renderer fails to load, or the context is lost, the CSS still takes over and no error appears. When the context is restored, the WebGL renderer takes back over. In tests, where there is no WebGL2, the still renders.
- [ ] Everything touched follows the design contract and the rig invariants: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, no rig color or glow on interface elements, and signal amber as the only interface accent.
- [ ] Behavior is built test-first through what a listener can perceive or do (no class-name or DOM-nesting assertions). Existing shell and view tests stay green; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width.
