# 05: Choreography

**What to build:** Make the rig perform. The hero heads run a cue list of five moves (fan, cross, tilt wave, parallel rake, and wordmark converge), each head with its own phase so movement travels through the rig as waves. A phrase arc builds each look over 64 bars, peaks as the beams meet behind the Sound City wordmark, and breaks down into the look change. Everything stays inside round one's motion caps. Under reduce motion, the converge pose holds still.

**Spec:** [Light Rig 2](../../light-rig-2-spec.md) (user stories 5, 7, 8)

**Blocked by:** 02 (Six looks and the rolling dark change), 03 (Hero heads and lenses)

**Status:** in-review

- [x] The five moves are pure functions of phrase time and head index, with per-head phase offsets:
  - **fan:** each row's heads open and close like a hand of cards
  - **cross:** the left half sweeps right and the right half sweeps left, crossing over the center
  - **tilt wave:** tilt rolls from the front row to the back
  - **parallel rake:** every head points at one angle and the set pans slowly
  - **converge:** the beams meet behind the wordmark, then release
- [x] Each look's 96 bars hold 6 cue slots of 16 bars. Each slot's first 8 bars morph from the previous pose on a cosine ease. Slot 5 (bars 64 to 80) is always the converge, and the other slots cycle moves 1 to 4 in an order set per look. Tests prove slots and morphs start and end on bar boundaries.
- [x] The phrase arc rises over bars 0 to 64, holds through the converge, and falls over bars 80 to 96. It scales haze density, lens brightness, and how many hero heads are lit (8 to 16 at `lg`, 4 to 8 below). Heads join and leave on bar boundaries with a 2-bar fade, never a cut.
- [x] The program can't read layout, so each head carries a converge weight from 0 to 1, eased over 8 bars. The renderer blends the head's direction toward the measured wordmark center by that weight. At the peak, the wordmark stands in a pool of colored light and stays legible at its ceiling. _Closed by [08: Converge payoff](08-converge-payoff.md): the beams now cross at a converge point above the wordmark, and the pool is at least as bright as slice 5's at `lg` widths._
- [x] The speed guard samples the full 18-minute cycle at 60 Hz. Every head's pan and tilt stay at or under 12°/s, including the converge blend checked against the room geometry at 1440×900, 1024×768, and 375×812.
- [x] The flash guard passes for every head over the full cycle: no sample-to-sample change over 0.01, and no pair of opposing changes of at least 10% of peak inside any 1 s window.
- [x] Under reduce motion, the rig shows the converge pose of the look at mount time at full phrase arc: beams meeting behind the wordmark, lenses lit, back wall on, and nothing moving. The `still` mode returns that pose at every time within a look. Changing the setting while the page is open applies at once, in both directions.
- [x] Nothing strobes, blinds, pulses on the beat, or cuts.
- [x] The pixel check passes at the converge peak of every look, at 1440×900, 1024×768, and 375×812.
- [x] Everything touched follows the design contract and the rig invariants: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, no rig color or glow on interface elements, and signal amber as the only interface accent.
- [x] Behavior is built test-first through what a listener can perceive or do (no class-name or DOM-nesting assertions). Existing shell and view tests stay green; test, typecheck, lint, and production build pass.
- [x] The PR includes before-and-after screenshots at 1440×900, 1024×768, and 375×812, including a converge peak, and a summary of what was checked at each width.
