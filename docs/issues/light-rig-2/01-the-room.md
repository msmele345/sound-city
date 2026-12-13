# 01: The room

**What to build:** Replace the overhead frame with a room. Above the For You masthead, a taller fly space shows a truss grid in one-point perspective that runs the length of the venue, with angular LED slabs hung between the front rows. The front rows run off both screen edges and the vanishing point sits behind the wordmark, so the listener stands under the rig. Distant structure fades into the haze, a back wall glows behind the wordmark, and Lights off shows the bare rig under work light. This slice changes the structure only. Looks, beams, and edge bars stay as round one has them until tickets 02, 03, and 04 replace them.

**Spec:** [Light Rig 2](../../light-rig-2-spec.md) (user stories 1, 6, 9)

**Blocked by:** Round one's [06 (Final rig checks and docs)](../light-rig/06-final-checks-and-docs.md) merged to `develop`

**Status:** ready-for-agent

- [ ] On `/`, the fly space is `min(42vh, 400px)` at `lg` and up and `min(32vh, 260px)` below. It is still present on first paint whatever the Lights setting, renderer, or reduce-motion state, so hydration never shifts the layout.
- [ ] The room's geometry is a pure function of the viewport and the measured zones, with tests:
  - 6 truss rows at `lg` and up, 4 below, numbered front to back, closer together as they recede
  - the front row spans past both viewport edges
  - 5 to 7 spines run front to back and meet at the vanishing point
  - the vanishing point is the center of the wordmark box
- [ ] 4 to 6 angular, edge-lit slabs hang between the front two rows in cold white. The nested-rectangle frame is gone.
- [ ] Structure, slabs, and the back wall fade toward the room's haze color with depth, so the back rows dissolve into fog.
- [ ] A back-wall wash glows at the vanishing point, behind the wordmark, in the current look's haze color until ticket 02 gives it its own.
- [ ] The renderer bakes the static structure into a mask texture on mount, on resize, and on context restore. Each frame reads the mask and lights it. Nothing in the bake depends on time.
- [ ] The rig state takes its round-two shape for the room: rows front to back, each with its own colors and level, plus structure, slabs, and the back wall. Round one's beams and bars stay in the state until tickets 03 and 04 replace them, so 02, 03, and 04 can each fill in their own part.
- [ ] Lights off shows house lights as the bare rig: truss rows, spines, and slabs at 15% in cold white, fading with depth, with everything else off. The ease to house lights and the parked frame work as before.
- [ ] Zones and ceilings are unchanged, and the pixel check passes for every round-one look at 1440×900, 1024×768, and 375×812, at the top of the page and scrolled into the feed.
- [ ] The rig invariants in the UX redesign contract match the spec: invariant 5 uses the round-two wording and invariant 8 (no new interface color) is added.
- [ ] Everything touched follows the design contract and the rig invariants: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, no rig color or glow on interface elements, and signal amber as the only interface accent.
- [ ] Behavior is built test-first through what a listener can perceive or do (no class-name or DOM-nesting assertions). Existing shell and view tests stay green; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1440×900, 1024×768, and 375×812 and a summary of what was checked at each width.
