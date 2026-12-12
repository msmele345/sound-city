# Spec: Light Rig — a live warehouse light show behind For You

> Triage label when published to the issue tracker: `ready-for-agent`

## Problem Statement

The warehouse system frames calm, scannable event data in concrete and steel.
It is legible and it passed the authenticity test, but the home page has none of
the feeling of the rooms Sound City sends listeners to. Chicago's big techno
rooms are defined by their lighting: an overhead rig, red LED bars down the
walls, beams fanning through haze. Radius, which has a source target in the
refresh pipeline, is the reference. The For You view should carry some of that
atmosphere.

Three constraints make this hard:

- **The design contract bans the raw materials.** `docs/ux-redesign.md` bans
  glow, neon accents, decorative gradients, and ambient motion, because the
  first dashboard used them to fake atmosphere and read as generic.
- **Light can't cost legibility.** Faint 12px text must keep 4.5:1. Measured
  from the tokens, the background behind it can rise from a relative luminance
  of 0.0031 (`--color-bg`) to 0.0092 and no further. That is a tint, not a
  light.
- **It can't distract or harm.** No strobing, no flashing, nothing that pulls
  the eye while a listener reads rows or tunes their taste profile, and full
  respect for reduce motion.

## Solution

Add the **rig**: a live light show drawn behind the For You view (`/`) and
nowhere else. It is the one sanctioned exception to the warehouse system's
no-glow rule, with its own written invariants.

- **Fixtures:** an overhead frame (stacked, edge-lit rectangles in
  perspective), vertical LED bars down the edges, and beam fans crossing in a V
  through drifting haze. No lasers in the first release, and no strobes,
  blinders, or beat pulses ever.
- **Composition:** a fixed, full-viewport layer behind the interface. Light is
  brightest in a new **fly space** above the masthead, behind the giant
  wordmark, and in the gutters. Behind the content column it is capped to a dark
  **floor**, so every token keeps its contrast.
- **Motion:** a phrase-locked 128 BPM clock. Beams sweep over 8 to 16 bars, bars
  chase at most one step per bar, and nothing pulses on the beat.
- **Color:** four **looks** (Red room, Violet haze, Split, Cold). Each holds for
  3 minutes and crossfades over 10 seconds. No rig color comes near the signal
  amber.
- **Liveness:** a **broadcast program**. The rig's state is a pure function of
  wall-clock time, so every listener sees the same look at the same moment, and
  a reload picks up mid-show.
- **Control:** a Lights button in the masthead (on by default, remembered in
  localStorage) that drops the rig to **house lights**. Reduce motion gets a
  still, lit room.
- **Technology:** a pure TypeScript show program feeds one WebGL2 fragment
  shader. No new dependencies. A CSS still is the fallback.

## User Stories

1. As a listener opening Sound City, I want the home page to feel like walking
   into a warehouse room with the lights running, so that the app carries the
   atmosphere of the nights it helps me find.
2. As a listener arriving on For You, I want the lights to rise out of a dark
   room over a couple of seconds, so that the page never flashes bright on load.
3. As a listener reading recommendations, I want every row, label, and control
   to stay as legible as it is today, so that the show never costs me the data.
4. As a listener using the Tune controls, saving, or dismissing, I want the rig
   to stay behind everything and ignore my pointer, so that it never blocks a
   click, a tap, or a focus ring.
5. As a listener, I want the show to move slowly and musically, with no strobes,
   flashes, or beat pulses, so that it stays at the edge of my attention.
6. As a listener sensitive to flashing light, I want the show to stay far under
   flash thresholds at all times, so that the page is safe to look at.
7. As a listener on a longer visit, I want the room to change color every few
   minutes through a slow crossfade, so that it feels live without sudden
   changes.
8. As a listener, I want to see the same look as everyone else at the same
   moment, and to pick up mid-show after a reload, so that it feels like one
   live room and not a loop restarting.
9. As a listener who needs to focus, I want a Lights button in the masthead
   that drops the show to house lights and remembers my choice, so that I can
   turn it off and have it stay off.
10. As a listener with reduce motion turned on, I want a still, lit room instead
    of a moving one, so that I get the atmosphere without the motion.
11. As a listener on a phone, I want a smaller rig at the top of the page that
    stops rendering once I've scrolled into the events, so that it doesn't
    drain my battery or crowd the screen.
12. As a listener whose browser lacks WebGL2, I want a still version of the
    current look instead of nothing or an error, so that the page still looks
    right.
13. As a listener on Events, Artists, Venues, or Saved, I want those views to
    stay calm work views, so that the rig stays the home page's arrival moment.
14. As a listener with the tab in the background, I want the rig to stop
    rendering, so that it costs nothing while I'm not looking.
15. As a keyboard or screen-reader user, I want the rig hidden from assistive
    technology and the Lights button to expose its pressed state, so that the
    page reads exactly as before, plus one toggle.

## Implementation Decisions

### The sanctioned exception

Add a section named **The rig (sanctioned exception)** to `docs/ux-redesign.md`.
Reword the hard "do not reintroduce" list so it says the bans on glow,
gradients, and neon accents apply to the **interface**, and that the rig is the
only place light is drawn. Copy these invariants into that section:

1. **Scope.** The rig renders on `/` only. It is `aria-hidden`, has
   `pointer-events: none`, takes no tab stops, and sits under the grain and the
   content.
2. **Rig color stays in the rig.** Rig colors exist only as data in the rig
   module. They are not Tailwind tokens, and no interface element uses them.
   No interface element gets glow, a text shadow, or a gradient because of the
   rig.
3. **Zone ceilings.** The background behind interface elements never exceeds
   its zone's luminance ceiling (see the zone table). The renderer enforces this
   per pixel.
4. **Amber exclusion.** No rig color has a hue from 39° to 89° (signal hue 64°,
   ±25°) at OKLCH chroma of 0.03 or more. That includes every crossfade frame.
5. **Motion caps.** No cuts. No fixture brightness reverses within 1 second.
   Looks crossfade over 10 seconds and hold for 3 minutes. Beam pan and tilt
   stay at or under 12° per second. No strobes, blinders, or beat pulses.
6. **Listener control.** Reduce motion gets a still frame. The Lights button
   gets house lights. Both react live, with no reload.
7. **Cost.** Render at half resolution, at most 30 fps. Pause when the tab is
   hidden. On phones, stop once the stage scrolls away. The renderer is
   lazy-loaded.

### Composition and layering

- **Fly space.** On `/` only, `PublicShell` renders an `aria-hidden` block above
  `LargeMasthead`. Its height is `min(30vh, 260px)` at `lg` and up, and
  `min(22vh, 180px)` below `lg`. It is always present on `/`, whatever the
  Lights setting, renderer, or reduce-motion state, so hydration never shifts
  the layout.
- **Layer order.** Body background, then the rig layer (`position: fixed`,
  `inset: 0`, `z-index: 0`), then the concrete grain (`body::before`, raised to
  `z-index: 1` so the grain textures the light), then content (`z-10`, as
  today). The sticky nav stays opaque `bg-bg`.
- **No parallax.** The rig is fixed to the viewport. When the page scrolls,
  floor-zone content slides over the top band, and the zone ceilings dim the
  frame and beams behind it while the gutters stay lit. No scroll-linked
  animation code is needed.

### Zones and ceilings

Ceilings are relative luminance (WCAG) of the composite background. Each is
90% of the limit computed from the tokens in `src/app/globals.css`.

| Zone | Where | Ceiling | Limit it protects |
|---|---|---|---|
| Open | The fly space, and everything outside the content column's content box (gutters and side padding) | none | No text there |
| Wordmark | The `Sound City` `h1` box | 0.231 (0.9 × 0.257) | `ink` display text at 3:1 (large text) |
| Stripe | The hazard-tape stripe box | 0.110 (0.9 × 0.122) | `signal` non-text at 3:1 |
| Floor | Everything else inside the content box: masthead label, manifest readout, Lights button, nav, status, `main`, footer | 0.0083 (0.9 × 0.0092) | `ink-faint` at 4.5:1. `ink-dim`, `ink`, and `signal` pass with more room. |

- Zones are marked with `data-rig-zone="open" | "wordmark" | "stripe"`. The floor
  is the default inside the content box. The renderer measures the marked rects
  each frame with `getBoundingClientRect` and passes them to the shader as
  uniforms (8 rects at most). The shader scales each pixel's color so its
  luminance stays at or under the ceiling of the strictest zone containing it.
- **Feather inward.** Soft edges happen inside the zone with the higher ceiling:
  the bottom of the fly space (at least 32px), the column's side padding, and
  inward from the edges of the wordmark box. Every point therefore meets the
  strictest zone that contains it. The floor must read as light falling off,
  never as a dark panel with hard edges (no cards).
- **What fits.** Full-strength red (0.187), violet (0.140), and magenta (0.180)
  fit under the wordmark ceiling, so the wordmark can sit on vivid color. Cold
  white (0.859) is capped to about a quarter of its strength there. The floor
  allows only a tint.

### Fixtures

- **Overhead frame:** 3 to 4 stacked, edge-lit rectangles in perspective,
  centered in the fly space and cold white in every look. Brightness breathes
  over 16 bars (30 s).
- **Edge LED bars:** vertical bars in the open gutters, one per ~48px of gutter
  width, at most 4 per side, none below `lg`. The chase steps at most once per
  bar (1.875 s), and each step is smoothed (no on/off).
- **Beam fans:** 6 to 8 beams per side from the frame, crossing in a V. Pan and
  tilt sweep over 8 to 16 bars, at or under 12°/s. Haze is slow drifting noise
  that only shows where a beam lights it.

### Looks

Starting values. They can be tuned freely as long as the guard tests pass.

| # | Look | Frame | Bars | Beams | Haze |
|---|---|---|---|---|---|
| 01 | Red room | cold white | red | red | red, low |
| 02 | Violet haze | cold white | violet, dim | violet | magenta |
| 03 | Split | cold white | red | violet | violet, low |
| 04 | Cold | cold white | deep blue | cold white | deep blue |

Colors (OKLCH): red `0.60 0.23 27`, violet `0.55 0.25 300`, magenta
`0.60 0.26 330`, deep blue `0.45 0.20 265`, cold white `0.95 0.02 250`.

### Show program

- **Broadcast clock.** Program time is `Date.now() mod 720 000` ms. Look *n*
  owns the window `[n × 180 s, (n + 1) × 180 s)` and crossfades to the next look
  over the last 10 s of that window. Interpolation is in OKLCH along the
  shortest hue arc. For these looks that arc runs through magenta and never
  through amber.
- **Phrase clock.** 128 BPM: a beat is 468.75 ms, a bar is 1.875 s, 8 bars are
  15 s. Sweeps and breathing start and end on 8- or 16-bar boundaries.
- **Pure.** `rigStateAt(epochMs, mode)` has no side effects and reads no
  layout. Bars are emitted for the maximum count (4 per side). The renderer
  uses as many as fit.
- **Arrival.** The first paint is the dark room. When the renderer is ready, a
  master fade rises over 2.4 s (ease-out, monotonic) and joins the program
  mid-show. Under reduce motion the rig appears in one step, the same way
  `.rise` is handled today. The master fade lives in the renderer, not in the
  program.
- **Hidden tab.** Stop rendering. On return, render the current broadcast time.
  Nothing replays.

### Lights and reduce motion

- **Lights button.** It uses the shared `Button`: the `pressed` variant when on,
  `quiet` when off. Its accessible name is always `Lights`, and `aria-pressed`
  carries the state. It sits in `LargeMasthead` next to the manifest readout and
  renders even while the counts are loading. Using `bg-panel text-signal` for the
  on state matches selected chips and segmented options.
- **Storage.** The localStorage key is `sound-city.lights.v1` (`"on"` or
  `"off"`, default `"on"`), next to the personalization key
  `sound-city.local-profile.v1`. The server renders the default. The rig reads
  storage before it starts, so a stored `"off"` never shows the show.
- **Off.** The master eases to house lights over about 1 s (one step under reduce
  motion). It renders one parked frame, then stops the loop. House lights are
  the frame at 15% in cold white, with beams, bars, and haze off.
- **Reduce motion.** A still, lit frame of the look at mount time: no fade, no
  crossfade, no sweep. A change to the media query applies live.

### Phones

Below `lg`, the fly space is smaller and there are no bars. The render scale
drops further, to `0.3 × devicePixelRatio`. An `IntersectionObserver` on the fly
space and masthead stops rendering once both have left the viewport, after one
last frame of the page as it then lies, which leaves the floor static. The rig
resumes when they come back.

### Renderer

- **WebGL2.** One full-screen triangle and one fragment shader. Rig state and
  zone rects arrive as uniforms. Beams are soft additive cones, haze is cheap
  animated noise, and the frame and bars are distance-field shapes. No new
  dependencies.
- **Cost.** The backing store is `0.5 × devicePixelRatio`, and the loop is
  capped at 30 fps. The renderer is loaded with a dynamic import after mount,
  so first paint and other routes pay nothing.
- **Budgets.** The renderer chunk is at most 12 kB gzipped. Per frame at
  1440×900 on an Apple M1–class machine, GPU time is at most 4 ms and
  main-thread JS at most 1 ms.
- **Fallback.** A CSS still of the current look, built from static gradients.
  It is used when WebGL2 is missing, the chunk fails to load, or the context is
  lost, and the WebGL renderer takes back over when the context is restored.
  The still paints the open zones (the fly space and gutters) plus a floor tint
  in the current look's haze color whose peak luminance is computed with the
  soft clamp and render headroom, so the floor holds by construction.
- **Pinning.** `?rig-at=<seconds>` freezes program time for screenshots when
  `process.env.NODE_ENV !== "production"`. Production ignores it.

### Module layout

All rig code lives in `src/components/dashboard/rig/`:

| File | Role |
|---|---|
| `looks.ts` | The four looks as OKLCH data. The only place rig colors exist. |
| `program.ts` | `rigStateAt(epochMs, mode)`, plus the broadcast and phrase clocks. |
| `ceilings.ts` | Zone ceilings, derived from a mirror of the theme tokens. |
| `color.ts` | OKLCH to linear sRGB, relative luminance, shortest-arc interpolation, `clampToCeiling`, `softClampToCeiling`. |
| `use-lights.ts` | The Lights preference (localStorage) and the reduce-motion subscription. |
| `light-rig.tsx` | Client component: the layer, zone measurement, renderer choice, loop, master fade. |
| `zones.ts` | Measures the zone rects the renderer and its ceilings follow. |
| `still-rig.tsx` | The CSS still. |
| `webgl-renderer.ts` | The lazy chunk: context, shader, uniforms, context-loss handling. |

Add an ESLint `no-restricted-imports` rule that blocks `looks`, `color`, and
`webgl-renderer` outside `src/components/dashboard/rig/**`, so the build stops
rig color from reaching the interface.

```ts
type Oklch = { l: number; c: number; h: number };
type LookId = "red-room" | "violet-haze" | "split" | "cold";
type RigMode = "show" | "still" | "house";

type RigState = {
  look: { current: LookId; next: LookId; crossfade: number }; // crossfade 0..1
  colors: { frame: Oklch; bars: Oklch; beams: Oklch; haze: Oklch }; // interpolated
  frame: { intensity: number }; // 0..1
  bars: readonly number[]; // 8 intensities: 4 left, then 4 right
  beams: readonly { pan: number; tilt: number; intensity: number }[]; // degrees, 0..1
  haze: { density: number; drift: number };
};

declare function rigStateAt(epochMs: number, mode: RigMode): RigState;
```

### Glossary

Add these to the Interface section of `GLOSSARY.md`:

- **Rig:** the live light show behind the For You view (overhead frame, edge
  LED bars, and beams in haze), drawn behind the interface and capped so it
  never costs legibility. The one sanctioned exception to the no-glow rule.
  _Avoid_: visualizer, background animation, effects.
- **Look:** one of the rig's four named color states. A look holds for three
  minutes and crossfades to the next. _Avoid_: theme, scene, palette.
- **Broadcast program:** the rig's fixed 12-minute program, a pure function of
  wall-clock time, so every listener sees the same look at the same moment.
- **Fly space:** the headroom above the For You masthead where the overhead
  frame hangs. _Avoid_: hero, banner.
- **Floor:** the zone behind the content column where rig light may only tint
  the concrete. _Avoid_: scrim, overlay, panel.
- **House lights:** the rig's parked, dim state when Lights is off.

### Phased delivery

Seven tickets in `docs/issues/light-rig/`. Each is a vertical slice that can be
seen working, and the show program grows with the first slice that needs each
part. Small PRs from `feat/` branches off `develop`, squash-merged. Each keeps
test, typecheck, lint, and build green.

1. **Still rig on For You.** The fly space, the layer and its order, the looks
   and the broadcast look choice, the CSS still in open zones, the arrival
   fade, `?rig-at=`, and the lint rule. The `ux-redesign.md` exception section
   and the glossary terms land here, with the first pixels. Blocked by nothing.
2. **Lights button and house lights.** The button, its storage, and the
   program's house mode. Blocked by 1.
3. **WebGL rig with brightness caps.** The lazy renderer drawing all fixtures at
   rest, the zones and ceilings, the pixel ceiling check script, and the
   fallback to the still. Blocked by 1.
   - **3a. Floor light falloff** (fast follow to 3). The floor uses its tint
     next to the fly space and gutters, the ceiling eases in through a soft
     clamp so light never cuts off in a straight line, the CSS still paints the
     floor tint too, and the pixel check gains lower bounds and an edge check.
     Blocked by 3.
4. **The moving show.** The phrase clock, look crossfades, flash-guard tests,
   the 30 fps loop, the hidden-tab pause, reduce motion, and the Lights easing.
   Blocked by 2 and 3.
5. **Phones and performance budget.** The lower render scale and the stop when
   the stage scrolls off on phones, the chunk budget from `next build`, and
   frame-time traces. Blocked by 4.
6. **Final checks and docs.** The full pixel check, the shot list, real-browser
   checks across a whole cycle, the `?rig-at=` note in
   `docs/screenshot-fixture.md`, and a final docs pass. Blocked by 3a and 5.

**What shipped.** The seven tickets were built in this order. 1 to 5 and 3a
are merged to `develop`, and 6 is the final checks and docs pass. Choices made
inside the plan, and one budget still open:

- The beam fans have 7 beams per side, and the bars a fixed 8-bar step chase.
  Both are within the ranges above.
- Ticket 5 added `npm run rig:budget` (chunk size and first-load check) and
  `npm run rig:trace` (Chrome trace) as local tooling, next to
  `npm run rig:ceilings`. The renderer chunk is 5.5 kB gzipped.
- **Open:** the 4 ms GPU budget is unconfirmed on an Apple M1–class machine.
  On an M4 Pro the shader measured a median of 2.15 ms and a p95 of 3.1 to
  4.5 ms per frame, so an M1 probably exceeds it. Closing the gap needs more
  shader work or a lower desktop render scale.

## Testing Decisions

- **What makes a good test:** assert what a listener can perceive and what the
  safety rules promise. The show program is tested as data. Components are
  tested through roles, names, and pressed state. Pixels are checked in a real
  browser. No class-name or DOM-nesting assertions.
- **TDD cadence:** red, green, refactor on every behavior, per the repo's
  `/tdd` skill.

### Show program seam (Vitest, pure)

- **Amber exclusion:** no look color has a hue in 39°–89° at chroma 0.03 or
  more. For every pair of consecutive looks and every fixture, 100 samples
  along the crossfade arc stay out of that band too.
- **Ceilings follow the tokens:** the test parses the `--color-*` OKLCH values
  from `src/app/globals.css` (prior art: `globals.css.test.ts`) and checks that
  the mirror in `ceilings.ts` matches. It then checks that the floor ceiling
  keeps `ink-faint`, `ink-dim`, `ink`, and `signal` at 4.5:1 or more, the
  wordmark ceiling keeps `ink` at 3:1 or more, and the stripe ceiling keeps
  `signal` at 3:1 or more, each with the 10% margin.
- **`clampToCeiling`:** the output never exceeds the ceiling and keeps hue.
- **Broadcast:** the same time gives the same state. `t` and `t + 720 s` match.
  The look index changes only at 180 s boundaries, and the crossfade runs 0 to 1
  across the last 10 s.
- **Flash guard:** sample one full 720 s cycle at 60 Hz. For each fixture,
  luminance is intensity × Y(color).
  - No sample-to-sample change over 0.01 (no cuts).
  - No pair of opposing changes, each at least 10% of that fixture's peak,
    inside any 1 s window.
  - Pan and tilt speed stay at or under 12°/s.
- **Phrase lock:** sweeps start and end on 8-bar boundaries at 128 BPM, and the
  bar chase steps only on bar boundaries.
- **Modes:** `still` returns the same state at every time within a look.
  `house` returns beams, bars, and haze at 0 and the frame at 0.15.
- **Master fade:** monotonic. It reaches 1 at 2.4 s and is a single step under
  reduce motion.

### Component seam (Testing Library, prior art `dashboard-shell.test.tsx`)

- On `/`, the rig layer and the fly space are present, `aria-hidden`, and not
  focusable. On `/events`, `/artists`, `/venues`, and `/saved`, neither renders,
  and there is no Lights button.
- `Lights` is a button with `aria-pressed="true"` by default. Clicking it sets
  `false`, writes `sound-city.lights.v1`, and survives a re-mount. Focus stays
  on the button.
- jsdom has no WebGL2, so the CSS still renders. That covers the fallback path.
- With `matchMedia` mocked to reduce motion, no animation frame loop starts.
- Every existing shell and view test stays green.

### Browser seam (real artifact)

- **Pixel ceiling check:** a local Playwright script
  (`scripts/screenshots/rig-ceilings.ts`) pins each look at mid-hold and
  mid-crossfade with `?rig-at=`. It runs at 1440×900, 1024×768, and 375×812,
  at the top of the page and scrolled into the feed. It hides interface text
  with `visibility: hidden` (layout and zone rects unchanged), takes a
  screenshot, and asserts the maximum relative luminance inside each zone rect
  is at or under its ceiling.
- **Screenshots:** a `screenshots:pr` shot list for each look at both standard
  widths, plus Lights off and reduce motion.
- **Performance:** a Chrome performance trace at 1440×900 showing GPU and JS
  frame time within budget, and the renderer chunk size from `next build`,
  reported in the PR.
- **Gate per PR:** `npm test`, `npm run typecheck`, `npm run lint`, and
  `npm run build`, plus a Vercel preview.

## Out of Scope

- **Laser sheets.** Thin, bright moving edges catch the eye more than soft
  beams do. A possible follow-up, confined to the fly space.
- **Strobes, blinders, beat pulses, hard cuts.** Excluded permanently.
- **The rig on Events, Artists, Venues, Saved, or admin.** Those stay calm work
  views.
- **Rig colors in the interface.** No accents, borders, or headings take rig
  color, and signal amber stays the only interface accent.
- **Audio.** No sound and no audio-reactive light.
- **Programs that follow the Chicago night or the listener's vibe.** Both were
  considered and rejected. Following the night is dim at lunch, when much
  planning happens. Following the vibe ties a form action to a whole-room
  change.
- **Crowd silhouettes, LED video-wall imagery, or any photo.**
- **three.js or any new runtime dependency.**
- **Automated visual regression in CI.** The pixel check is local tooling, like
  `screenshots:pr`.

## Further Notes

- The Radius photos are reference for the lighting vocabulary only. The rig
  uses no venue name, logo, or photo.
- The looks' color values, fixture counts, and sweep ranges are tunable as long
  as the guard tests pass. The ceilings are not tunable: they come from the
  tokens, and the tests recompute them if the tokens change.
- Luminance numbers in this spec came from converting the `@theme` OKLCH tokens
  to linear sRGB: `bg` 0.0031, `bg-deep` 0.0015, `panel` 0.0067, `ink-faint`
  0.2162, `ink-dim` 0.3147, `signal` 0.4672, `ink` 0.8713.
- Design decisions were settled in a grilling session on 2026-12-10: a
  sanctioned exception, For You only, a fixed room with a dark floor, rotating
  looks with guards, the frame plus bars plus beams and haze, a phrase-locked
  clock, a broadcast program, Lights on by default, a still room under reduce
  motion, a fly space plus wordmark stage, a scaled-down rig on phones, and a
  WebGL2 shader with no dependencies.
