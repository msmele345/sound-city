# 02: Lights button and house lights

**What to build:** Let a listener turn the show down. A Lights button in the large masthead switches the rig between the show and house lights. The browser remembers the choice, as it does the taste profile. House lights keep the overhead frame dimly visible, with no beams, bars, or haze. Easing between the two and stopping the render loop come with the moving show in ticket 04.

**Spec:** [Light Rig](../../light-rig-spec.md) (user stories 9, 15)

**Blocked by:** 01 (Still rig on For You)

**Status:** ready-for-agent

- [ ] On `/`, the large masthead shows a button named "Lights" next to the manifest readout, and it renders while the catalog counts are still loading. It is the shared button: pressed style when on, quiet style when off. Its name never changes; `aria-pressed` carries the state.
- [ ] Lights is on by default. Clicking toggles it, keeps focus on the button, and stores the choice in localStorage under `sound-city.lights.v1` as `"on"` or `"off"`.
- [ ] A reload restores the stored choice. A stored `"off"` never shows the show, not even for one frame, because the rig reads the choice before it lights.
- [ ] The show program has a house-lights mode: the frame at 15% in cold white, and beams, bars, and haze at 0. A test covers it.
- [ ] With Lights off, the rig shows house lights. Turning it back on fades the show up the same way as on arrival, or in one step under reduce motion.
- [ ] Events, Artists, Venues, and Saved have no Lights button.
- [ ] Everything touched follows the design contract and the rig invariants: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, no rig color or glow on interface elements, and signal amber as the only interface accent.
- [ ] Behavior is built test-first through what a listener can perceive or do (no class-name or DOM-nesting assertions). Existing shell and view tests stay green; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width.
