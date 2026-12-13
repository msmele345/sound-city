# 03: Hero heads and lenses

**What to build:** Light the whole rig instead of the middle of it. Moving heads on the front rows throw long beams the full height of the viewport, raking through the gutters past the masthead. Every head on the rear rows is a lens glowing in the haze, smaller and dimmer with depth, and the lenses chase from the front of the room to the back. Two haze layers drift at different speeds, so the room has depth even where nothing moves. The heads hold static poses: choreography comes in ticket 05.

**Spec:** [Light Rig 2](../../light-rig-2-spec.md) (user stories 1, 2, 6)

**Blocked by:** 01 (The room)

**Status:** ready-for-agent

- [ ] 8 hero heads hang on each of the front two rows at `lg` and up (16 in total), and on the front row only below `lg` (8 in total). Round one's two central fans are gone.
- [ ] Each hero head throws a beam the full height of the viewport. Beams scatter more near the head and thin out along the throw. Behind the content column they fall to the floor tint, so they read as passing behind the content.
- [ ] Every head on a row without hero heads is a lens: a glowing point with a short soft cone and no long throw. There are 8 per row, so 32 at `lg` and 24 below, fading toward the haze color with depth.
- [ ] Lenses chase from the front row to the back, one step per bar, with each step smoothed. A test proves the chase steps only on bar boundaries and passes the flash guard.
- [ ] Each head carries its own pan, tilt, and intensity in the rig state, so ticket 05 can move heads independently. In this ticket every head holds a fixed pose.
- [ ] The haze has two layers: a near layer that is larger and drifts over 32 bars, and a far layer that is finer and drifts over 64 bars. Haze shows where light falls on it.
- [ ] House lights turn heads, lenses, and haze off. Reduce motion shows them lit and still.
- [ ] The pixel check passes for every look at 1440×900, 1024×768, and 375×812, at the top of the page and scrolled into the feed.
- [ ] Everything touched follows the design contract and the rig invariants: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, no rig color or glow on interface elements, and signal amber as the only interface accent.
- [ ] Behavior is built test-first through what a listener can perceive or do (no class-name or DOM-nesting assertions). Existing shell and view tests stay green; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1440×900, 1024×768, and 375×812 and a summary of what was checked at each width.
