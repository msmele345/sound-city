# 04: The moving show

**What to build:** Bring the rig to life. The show program moves every fixture on a 128 BPM phrase clock and crossfades between looks, and the renderer runs it as a 30 fps loop. Everything moves slowly and stays far under flash thresholds. Reduce motion keeps a still room, a background tab costs nothing, and Lights off stops the loop.

**Spec:** [Light Rig](../../light-rig-spec.md) (user stories 5, 6, 7, 8, 10, 14)

**Blocked by:** 02 (Lights button and house lights), 03 (WebGL rig with brightness caps)

**Status:** ready-for-agent

- [ ] The program runs on a 128 BPM phrase clock, where a bar is 1.875 s:
  - beam pan and tilt sweep over 8 to 16 bars
  - the frame's brightness rises and falls over 16 bars
  - the bar chase steps at most once per bar, and each step is smoothed
  - a test proves sweeps start and end on 8-bar boundaries
- [ ] Each look crossfades to the next over the last 10 s of its 3-minute window, in OKLCH along the shortest hue arc. A test proves samples along every fixture's crossfade stay outside the amber band.
- [ ] The program is a pure function of wall-clock time and mode. Time `t` and `t + 720 s` give the same state, so a reload picks up mid-show and every listener sees the same state at the same moment.
- [ ] A flash-guard test samples one full 12-minute cycle at 60 Hz. For each fixture, luminance is intensity × the luminance of its color. The test requires all of the following:
  - no change between consecutive samples above 0.01
  - no pair of opposing changes, each at least 10% of that fixture's peak, inside any 1 s window
  - beam pan and tilt at or under 12°/s
- [ ] Nothing strobes, blinds, pulses on the beat, or cuts.
- [ ] The loop is capped at 30 fps. It stops when the tab is hidden, and on return it renders the current broadcast time without replaying.
- [ ] Under reduce motion, the rig shows a still frame of the look at mount time: no sweep, no crossfade, no fade. Changing the setting while the page is open applies at once, in both directions. A test proves no animation frame loop starts under reduce motion.
- [ ] Turning Lights off eases to house lights over about 1 s, renders one parked frame, and stops the loop. Turning it on fades the show back up. Under reduce motion both happen in one step.
- [ ] Everything touched follows the design contract and the rig invariants: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, no rig color or glow on interface elements, and signal amber as the only interface accent.
- [ ] Behavior is built test-first through what a listener can perceive or do (no class-name or DOM-nesting assertions). Existing shell and view tests stay green; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width.
