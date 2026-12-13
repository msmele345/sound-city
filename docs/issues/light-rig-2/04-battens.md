# 04: Battens

**What to build:** Turn the flat edge bars into the room's side walls. LED battens hang from both ends of each truss row. Front battens are long and sit at the outer edges, rear ones are shorter, closer to the center, and fogged by depth, so the walls recede toward the vanishing point. The front battens run down the open gutters below the fly space, so the room continues while the listener scrolls. The batten chase travels from the front row to the back.

**Spec:** [Light Rig 2](../../light-rig-2-spec.md) (user story 1)

**Blocked by:** 01 (The room)

**Status:** ready-for-agent

- [ ] At `lg` and up, a batten hangs from each end of each truss row, in perspective. Battens get shorter and closer to the center with depth and fade toward the haze color.
- [ ] The front battens run down the open gutters below the fly space, at most one per ~48px of front gutter. They never enter the content column.
- [ ] Below `lg` there are no battens, and at 375px there is no horizontal scrolling.
- [ ] Battens chase one row per step, front to back, at most once per bar, with each step smoothed. A test proves the chase steps only on bar boundaries and passes the flash guard.
- [ ] Battens take the current look's batten color, and they go dark and change color with their row in a look change once ticket 02 has landed.
- [ ] Round one's flat edge bars are gone from the rig state and the renderer.
- [ ] House lights turn battens off. Reduce motion shows them lit and still.
- [ ] The pixel check passes for every look at 1440×900 and 1024×768, at the top of the page and scrolled into the feed. At 1024 the 48px gutter still holds every batten outside the content box.
- [ ] Everything touched follows the design contract and the rig invariants: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, no rig color or glow on interface elements, and signal amber as the only interface accent.
- [ ] Behavior is built test-first through what a listener can perceive or do (no class-name or DOM-nesting assertions). Existing shell and view tests stay green; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1440×900, 1024×768, and 375×812 and a summary of what was checked at each width.
