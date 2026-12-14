# 06: Phones and the M1 budget

**What to build:** Keep the bigger room cheap. On phones it is the scaled room (4 rows with their strips, 8 hero heads, lenses, the back wall, and the converge, with no battens), rendered at a low scale and stopped once the stage scrolls away. On desktop, the rig meets the 4 ms GPU frame budget on an Apple M1–class machine, which round one left unconfirmed. The PR shows the measured numbers.

**Spec:** [Light Rig 2](../../light-rig-2-spec.md) (user stories 10, 11)

**Blocked by:** 04 (Battens), 05 (Choreography)

**Status:** ready-for-agent

- [ ] Below `lg`, the room has 4 rows with their strips, 8 hero heads on the front row, 24 lenses, the back wall, the converge, and no battens. It renders at 0.3 × the device pixel ratio.
- [ ] Below `lg`, rendering stops once the fly space and the masthead have both left the viewport, after one last frame of the page as it then lies. It resumes at the current broadcast time when either comes back.
- [ ] At 375px there is no horizontal scrolling, and the nav and the top of For You are on the first screen at 375×812.
- [ ] A trace at 375×812 shows the rig rendering at the top of the page and no rig frames while the feed is on screen.
- [ ] A Chrome performance trace at 1440×900 on an Apple M1–class machine shows at most 4 ms of GPU time and 1 ms of main-thread JS per frame, across a converge peak and a rolling dark change. If it doesn't, apply in order until it does, and report each step's numbers:
  1. draw the haze at quarter resolution in its own pass and upsample it
  2. drop the desktop render scale from 0.5 to 0.4 × the device pixel ratio
- [ ] The renderer's chunk in `next build` output is at most 12 kB gzipped, and the first-load JS for `/` and every other route excludes it.
- [ ] Everything touched follows the design contract and the rig invariants: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, no rig color or glow on interface elements, and signal amber as the only interface accent.
- [ ] Behavior is built test-first through what a listener can perceive or do (no class-name or DOM-nesting assertions). Existing shell and view tests stay green; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1440×900, 1024×768, and 375×812 and a summary of what was checked at each width.
