# Spec: Light Rig 2 — the room behind For You

> Triage label when published to the issue tracker: `ready-for-agent`
>
> Builds on `docs/light-rig-spec.md` (round one). Everything there still holds
> unless this spec changes it. The changes are listed under
> [Changes to round one](#changes-to-round-one).

## Problem Statement

Round one gave the For You view a live light show, and it works: it is legible,
safe, live, and cheap. It doesn't yet feel like a real room. Compared with
photos of Chicago's big techno rooms, three things are missing:

- **No depth.** The overhead frame is four nested rectangles that read as a
  neon sign. In a real venue the ceiling is a structure that runs away from you:
  truss rows and LED panels repeat into the distance, and every row carries
  fixtures.
- **One light source.** Both beam fans come from the middle 20% of the width,
  move in lockstep with one shared pan and tilt, and fade out before the
  wordmark. Real beams come from the whole rig, span the room, and move as
  waves.
- **No contrast.** Each look is about one hue. The rooms in the references
  get their punch from beams in one color cutting through a room washed in
  another: cyan on red, green on red.

The round-one constraints stay. The floor behind content is still only a tint,
the amber exclusion still holds, and the motion caps don't change. Round two
has to get more spectacular inside those limits, not by loosening them.

## Solution

Replace the frame with a **room**: a truss grid in one-point perspective that
runs the length of the venue, with an LED **strip** lining every truss row,
**hero heads** throwing long beams, **lenses** glowing on the rear rows, and
**battens** hanging down the side walls.

- **Stage:** a taller fly space (`min(42vh, 400px)` at `lg`, `min(32vh, 260px)`
  below). The front trusses run past both screen edges, and the vanishing
  point sits behind the wordmark, so the listener stands under the rig rather
  than looking at a picture of it.
- **Light:** 16 hero heads on the front two rows throw beams the full height of
  the viewport. 32 lenses on the rear rows glow in the haze, fading with
  depth. Aerial perspective, a back-wall wash, and two drifting haze layers
  give the room depth.
- **Color:** six looks, each with a room color and fixture colors, three of
  them contrasting. Looks change by a **rolling dark change** that travels
  from the front of the room to the back.
- **Motion:** a cue list of five moves (fan, cross, tilt wave, parallel rake,
  wordmark converge) with per-head phase offsets, shaped by a **phrase arc**
  that builds and breaks down over each look. Every round-one cap still holds.
- **Rendering:** the static structure is baked into a mask texture on mount
  and resize. Each frame only lights it. The M1 GPU budget left open in round
  one gets closed here.

## User Stories

1. As a listener opening Sound City, I want the home page to feel like
   standing under a real rig, with the ceiling running away from me down the
   length of the room, so that the app feels like the rooms it sends me to.
2. As a listener, I want beams to come from the whole rig and cross the room,
   not from one point in the middle, so that the light feels like a venue and
   not an icon.
3. As a listener, I want some looks where the beams contrast with the room,
   so that the show has the color punch of a real night.
4. As a listener on a longer visit, I want each look change to travel through
   the room from front to back, so that it feels like an operator at work and
   not a fade.
5. As a listener, I want the beams to meet behind the Sound City wordmark once
   per look, so that the room and the brand feel like one place.
6. As a listener reading recommendations, I want every row, label, and control
   to stay exactly as legible as round one, so that the room never costs me
   the data.
7. As a listener sensitive to motion or flashing light, I want the show to
   stay within every round-one cap, so that more life never means more risk.
8. As a listener with reduce motion turned on, I want the room's best moment
   held still, so that I get the full look without the movement.
9. As a listener who turns Lights off, I want to see the bare rig under work
   light, so that the room is quiet but still there.
10. As a listener on a phone, I want a smaller version of the same room, so
    that I'm not left with a lesser home page.
11. As a listener on an older laptop, I want the room to run smoothly, so that
    a richer show never makes the page stutter.
12. As a listener whose browser lacks WebGL2, I want a still in the current
    look's colors, so that the page still looks right.

## Implementation Decisions

### Changes to round one

| Round one | Round two |
|---|---|
| Overhead frame: 3 to 4 nested, edge-lit rectangles | The room: truss grid, strips, hero heads, lenses, battens |
| Fly space `min(30vh, 260px)` at `lg`, `min(22vh, 180px)` below | `min(42vh, 400px)` at `lg`, `min(32vh, 260px)` below |
| Edge LED bars: flat vertical lines in the gutters | Battens: hung from the truss ends, in perspective |
| 2 fans of 7 beams from the center, one shared pan and tilt | 16 hero heads on the front two rows, each with its own phase |
| 4 looks × 3 min = 12-minute cycle | 6 looks × 3 min = 18-minute cycle |
| Shortest-arc OKLCH crossfade over 10 s | Rolling dark change for fixtures, neutral-waypoint crossfade for the room, over an 8-bar (15 s) window |
| One sweep, one breath | Cue list of five moves and a phrase arc |
| Reduce motion: a still frame of the look | The look's converge pose, held |
| House lights: the frame at 15% in cold white | The bare truss at 15% in cold white |

Everything else in round one stays: the zones and ceilings, the amber
exclusion, the motion caps (no cuts, no reversal within 1 s, at most 12°/s, at
most one chase step per bar, no strobes, blinders or beat pulses), the
broadcast clock, the 128 BPM phrase clock, the arrival fade, the Lights
button and its storage, the hidden-tab pause, the phone scroll-away stop,
`?rig-at=`, the lazy renderer chunk, and the lint rule.

### Invariants

Update **The rig (sanctioned exception)** in `docs/ux-redesign.md`. Invariants
1 to 4 and 6 are unchanged. Invariant 7 changed only when slice 6 dropped the
desktop render scale from 0.5 to 0.4 × `devicePixelRatio` (see Budgets).
Invariant 5 becomes:

5. **Motion caps.** No cuts. No fixture brightness reverses within 1 second.
   Looks change over an 8-bar window (15 s) and hold for 3 minutes. Fixtures
   change color only at zero intensity. Beam pan and tilt stay at or under
   12° per second for every head, including the wordmark converge. Chases
   step at most once per bar. No strobes, blinders, or beat pulses.

Add one invariant:

8. **No new interface color.** The room's back wall, strips, and lenses are rig
   color. Like every rig color, they exist only in the rig module and pass the
   amber exclusion.

### The room

The room is one-point perspective, with the vanishing point at the center of
the wordmark box, horizontally and vertically. All geometry is computed from
the viewport and the measured zone rects, in a pure module (`room.ts`), so the
bake pass, the light pass, and the tests share one description.

- **Rows.** Lateral truss rows at increasing depth: 6 at `lg` and up, 4 below.
  The front row spans wider than the viewport, so its ends run off both edges.
  Rows get closer together as they recede.
- **Spines.** 5 to 7 longitudinal trusses running front to back and converging
  on the vanishing point. Together with the rows they make the grid.
- **Strips.** Every truss row carries an LED strip along its lower chord,
  running the full length of the row, so the front strips run off both screen
  edges. Strips light the room's structure in the look's strip color and go
  dark row by row in the rolling dark change. Spines carry no strip: lit spines
  would converge on the vanishing point, behind the wordmark.
- **Hero heads.** 8 moving heads on each of the front two rows (16 in total),
  on the front row only below `lg` (8 in total). Each throws a long beam.
- **Lenses.** Every head on a row without hero heads is a lens: a glowing
  point in the haze with a short soft cone and no long throw. 8 per row: 32 at
  `lg` (rows 3 to 6), 24 below (rows 2 to 4).
- **Battens.** Vertical LED battens hang from both ends of each row. Front
  battens are long and sit at the outer edges. Rear battens are shorter,
  closer to the center, and fogged by depth, so they form side walls that
  recede toward the vanishing point. The front battens run down the open
  gutters below the fly space. At most one batten per ~48px of gutter at the
  front, none below `lg`.
- **Aerial perspective.** Structure, strips, lenses, and battens fade toward
  the room's haze color with depth, so the back rows dissolve into fog.
- **Back wall.** A soft wash in the back-wall color at the vanishing point,
  behind the wordmark and under its ceiling.
- **Haze.** Two noise layers. The near layer is larger and drifts faster (a
  32-bar period), the far layer is finer and slower (64 bars). Beams scatter
  more near the fixture and thin out along the throw. No raymarching.

The zones and ceilings don't change. The room is brightest in the open zones,
wordmark-bright behind the wordmark, and a tint on the floor. When the page
scrolls, floor-zone content slides over the room, and the gutters keep the
battens and beam throws, as in round one.

### Looks

Starting values. They can be tuned freely as long as the guard tests pass.

| # | Look | Room (haze) | Back wall | Strips | Battens | Beams | Lenses |
|---|---|---|---|---|---|---|---|
| 01 | Red room | red | red | red | red | red | red |
| 02 | Cyan cut | red | red | red | red | cyan | cold white |
| 03 | Violet haze | magenta | violet | violet | violet | violet | violet |
| 04 | Green rig | deep green, dim | deep green | green | green | green (second row cold white, from light rig 3) | green |
| 05 | Acid split | magenta | violet | magenta | magenta | green | magenta |
| 06 | Cold | deep blue | deep blue | deep blue | deep blue | cold white | cold white |

Strips start in the battens' color, so the truss glows in the room's LED color
and the beams carry the contrast, as in the reference photos. A cold-white
strip on every row would turn the ceiling into a white grid in every look.

Colors (OKLCH), all in the sRGB gamut and clear of the amber band:

| Color | Value | Relative luminance |
|---|---|---|
| red | `0.60 0.23 27` | 0.187 |
| violet | `0.55 0.25 300` | 0.140 |
| magenta | `0.60 0.26 330` | 0.180 |
| deep blue | `0.45 0.20 265` | 0.083 |
| cold white | `0.95 0.02 250` | 0.859 |
| cyan | `0.80 0.13 200` | 0.540 |
| green | `0.75 0.20 150` | 0.459 |
| deep green | `0.45 0.12 150` | 0.099 |

Red, violet, magenta, deep blue, and deep green fit under the wordmark ceiling
(0.231) at full strength. Cyan and green don't: behind the wordmark they are
capped to about 43% and 50% of full strength. They keep their hue and still
read as vivid, but the converge pool is brightest in looks 01, 03, and 05.

Green-rig keeps its room dim so the hazard stripe stays the only warm thing on
screen.

Light adds where it overlaps, so the amber exclusion also covers mixes: every
pair of colors that can share the screen (within a look, and across a change,
when the roll shows both looks) stays out of the amber band at every additive
ratio. Green on red fails that test. The beam pool reads yellow-amber, so Acid
split puts its green beams in a magenta room instead. No beam hue under about
190° clears red, and 190° is next to Cyan cut's cyan.

Battens and strips share a luminance peak at red's (0.19), as beams and haze
share one, so Green rig's green battens and strips light the gutters and their
edge into the floor no harder than Red room's red ones.

### Look changes

The broadcast cycle is 1080 s (`Date.now() mod 1 080 000`). Look *n* owns
`[n × 180 s, (n + 1) × 180 s)`, which is exactly 96 bars. The change to the
next look happens in the last 8 bars (15 s) of the window.

- **Fixtures: rolling dark change.** Each row's fixtures (its strip, hero
  heads on the front rows, lenses on the rear rows, and the battens hung from
  that row) fade down over 2 bars on a cosine ease, hold dark for half a bar, take
  the new look's colors at zero intensity, then rise over 2 bars. Row *k*
  starts half a bar after row *k − 1*, so the change travels from the front of
  the room to the back. With 6 rows the roll lasts 7 bars, inside the window.
  No fixture color is ever interpolated, so no fixture can pass through amber.
- **Room: crossfade through neutral.** Haze and back wall crossfade over the
  same 8 bars along a two-leg OKLab path: a straight line from the old color
  to a neutral waypoint (chroma 0, mean lightness), then a straight line to
  the new color. A straight line toward the neutral axis keeps its hue, so each
  leg holds the hue of its end color and the path can't enter the amber band.

A single straight OKLab line isn't safe for these looks. Measured with
`color.ts`, the line from deep green to red (look 04 to 05) has 36% of its
samples inside the amber band at chroma 0.03 or more. The neutral-waypoint
path has none.

### Choreography

A **cue** is one of five moves for the hero heads. Each is a pure function of
phrase time and head index. Every head gets its own phase offset, so moves
travel through the rig as waves instead of moving in lockstep.

1. **Fan.** Each row's heads open and close like a hand of cards, offset by
   head.
2. **Cross.** The left half of each row sweeps right and the right half sweeps
   left, so the beams cross over the center of the room in an X.
3. **Tilt wave.** Tilt rolls from the front row to the back, so a wave travels
   down the length of the venue.
4. **Parallel rake.** All heads point at one angle and the whole set pans
   slowly across the room.
5. **Wordmark converge.** The heads sweep in and their beams cross in the fly
   space above the wordmark, then carry on down and pool on it, then release.

**Cue list.** Each look's 96 bars hold 6 cue slots of 16 bars. On
non-converge slots, the first 4 bars morph from the previous slot's pose on a
cosine ease (shortened from 8 in round three). Slot 5 (bars 64 to 80) is always
the converge, and keeps its 8-bar morph alongside its 8-bar gather and release
around bar 72 so outer beams don't whip out of the 1024px gutters inside 1 s.
The other slots cycle through moves 1 to 4 in an order set per look, so looks
differ in motion as well as color. In round three, the fan runs on a 12-bar
sine pan period (4° to 34°, ~4.2°/s peak, decoupling from the 8-bar batten
chase) and the cross on a 16-bar sine pan period (±24°, ~5.0°/s peak).

**Phrase arc.** One value per look, from 0 to 1. It rises over bars 0 to 64,
holds at 1 through the converge, and falls over bars 80 to 96 into the dark
change. It scales haze density, how many hero heads are lit (12 to 16 at `lg`,
6 to 8 below; raised from 8 and 4 in round three, with inner pairs 3/4 and
11/12 joining at arc 0.75 and 1.0), and lens brightness (scaled 0.8 to 1 over
the arc, giving a 0.28 floor during the hold against the 0.35 chase trough;
raised from 0.55 in round three). Heads join and leave on bar boundaries with a
2-bar fade, never a cut.

**Lens chase.** Rear-row lenses chase from the front of the room to the back,
one step per bar, with each step smoothed and the 8-bar step table from round
one. Battens chase the same way, one row per step, so light visibly travels
the length of the venue even while the beams hold.

**Converge aim.** The program can't read layout, so it doesn't aim at the
wordmark directly. Each head carries a `converge` weight from 0 to 1. The
renderer blends the head's direction toward the **converge point** by that
weight. `room.ts` computes the point from the measured zones, like the
vanishing point: the wordmark's horizontal center, high enough in the fly
space that the crossing and its reach (`convergeReachPx`) end above the fly
space's feather into the floor. The beams cross there in plain view and carry
on down, and their soft cones pool on the wordmark under its ceiling. The
converge move itself is only a slow sway around straight down, so the weight
does all the gathering. The speed guard checks the blended angles against the
room geometry at 1440×900, 1024×768, and 375×812.

**Converge stagger.** `convergeWeight(head, bars)` in `cues.ts` is 0 outside
bars 64 to 80 and 1 at bar 72. Every head rises on a cosine ease from bar 64
and falls to 0 by bar 80. On the front row the inner heads lead: heads 3 and 4
arrive 3 bars early and hold until 3 bars after the peak, the next pair 2, the
next 1, and the outer pair and the whole second row follow the single 8-bar
curve. The outer heads can't arrive later instead: the second row's outer
heads swing about 85° to the converge point at 1024×768, which already uses
the whole 12°/s budget over 8 bars.

Slice 5 shipped the weight rising over bars 64 to 72 and falling over 72 to
80, aimed at the wordmark center, so the beams met behind the wordmark at bar
72. Crisp beam cores stay out of the wordmark zone, because 16 cores meeting
there broke the 4px edge step into the floor, so the meeting point itself was
hidden. Slice 8 moved the meeting point up into the fly space (see What
shipped). The wordmark's pool is still each beam's wide soft cone, weighted
only where the wordmark zone is.

### Resting states

- **Reduce motion:** the converge pose of the look at mount time, at full
  phrase arc: hero beams crossing at the converge point above the wordmark and
  pooling on it, lenses lit, back wall on,
  no chase, no sweep, no dark change. The look doesn't change during the
  visit. A change to the media query applies live, as today.
- **House lights (Lights off):** the bare rig under work light. The truss rows,
  and spines show at 15% in cold white, fading with depth. Strips, beams,
  lenses, battens, haze, and the back wall are off. The ease to house lights
  and the parked frame work as in round one.
- **CSS still (no WebGL2, chunk failure, context loss):** round one's still,
  recolored for the six looks, plus one radial gradient for the back wall. It
  draws no structure. The floor tint stays calibrated by construction.

### Renderer

- **Bake pass.** On mount, on resize, and on context restore, draw the room's
  structure once into an RGBA8 mask texture at the render scale: truss edges,
  strips, lens and head positions, and depth. Batten geometry was planned
  for the bake too, but the mask's four channels are full (truss, strip and
  their two depths), so the light pass draws the 12 battens from `room.ts`
  each frame, as it does the lenses. Slice 4 shipped it that way.
  The bake depends only on the viewport and the zone rects, never on time.
- **Light pass.** Each frame, one full-screen fragment shader reads the mask,
  colors each part by its row's current color and level, applies aerial
  perspective, the back wall, and the two haze layers, adds the hero beams,
  and applies the zone ceilings exactly as round one does. Lens halos that
  overlap can be computed per frame from row positions if the mask can't
  carry them. The budget decides.
- **Uniform shape.** Per-row colors and levels (6 rows), per-head direction,
  intensity, and converge weight (16 heads), lens levels per row, room colors,
  and the zone rects. Up to 8 zone rects, as today.
- **Budgets.** At 1440×900 on an Apple M1–class machine: GPU time at most
  4 ms per frame, main-thread JS at most 1 ms. The renderer chunk stays at most
  12 kB gzipped (5.5 kB today). If the GPU budget fails, apply in order:
  1. Draw the haze at quarter resolution in its own pass and upsample.
  2. Drop the desktop render scale from 0.5 to 0.4 × `devicePixelRatio`.
- **Phones.** Render scale stays at 0.3 × `devicePixelRatio`, and the
  `IntersectionObserver` stop works as today. The room is the scaled version
  described above: 4 rows with their strips, 8 hero heads, lenses, back wall, the
  converge, and no battens.

### Module layout

All rig code stays in `src/components/dashboard/rig/`.

| File | Change |
|---|---|
| `looks.ts` | Six looks with room and fixture roles. Still the only place rig colors exist. |
| `program.ts` | The 18-minute broadcast clock, the look change, the phrase arc, `rigStateAt`. |
| `cues.ts` | New. The five moves, the per-look cue lists, per-head phase offsets. Pure. |
| `room.ts` | New. Room geometry from viewport and zones: rows, spines, strips, heads, lenses, battens, vanishing point. Pure. |
| `color.ts` | Adds `interpolateViaNeutral`. Round one's `interpolateOklch` is deleted once nothing uses it. |
| `webgl-renderer.ts` | The bake pass and the light pass. |
| `still-rig.tsx` | Six looks, back-wall gradient. |
| `light-rig.tsx`, `zones.ts`, `ceilings.ts`, `use-lights.ts` | Unchanged except for the new state shape and fly space heights. |

Add `cues` and `room` to the ESLint `no-restricted-imports` rule, next to
`looks`, `color`, and `webgl-renderer`.

```ts
type LookId =
  | "red-room" | "cyan-cut" | "violet-haze" | "green-rig" | "acid-split" | "cold";
type CueId = "fan" | "cross" | "tilt-wave" | "rake" | "converge";

type FixtureColors = { strips: Oklch; battens: Oklch; beams: Oklch; lenses: Oklch };

type RigState = {
  look: { current: LookId; next: LookId; change: number }; // change 0..1 over the 8-bar window
  room: { haze: Oklch; backWall: Oklch; backWallLevel: number };
  /** Front to back, 6 entries; phones use the first 4. */
  rows: readonly {
    colors: FixtureColors; // the old look's until this row goes dark, then the new one's
    level: number; // the dark-change dim for this row, 0..1
    lenses: readonly number[]; // 8 chase levels, 0..1, used where the layout makes this a lens row
    batten: number; // chase level, 0..1
  }[];
  structure: { level: number; color: Oklch }; // work light on truss rows and spines
  strips: { level: number }; // the 16-bar breath; each row's strip also takes its row's level
  /** 16 hero heads: front row left to right, then second row. Phones use the first 8. */
  heads: readonly { pan: number; tilt: number; intensity: number; converge: number }[];
  cue: { current: CueId; next: CueId; morph: number };
  arc: number; // phrase arc, 0..1
  haze: { density: number; nearDrift: number; farDrift: number };
};

declare function rigStateAt(epochMs: number, mode: RigMode): RigState;
```

### Glossary

Update **Rig** in the Interface section of `GLOSSARY.md`: it is now the room
(truss grid, strips, hero heads, lenses, battens, beams in haze). Remove the
overhead frame and the edge LED bars from it. Add:

- **Room:** the rig's structure in perspective, running the length of the
  venue behind For You. _Avoid_: scene, stage, set.
- **Truss row:** one lateral truss at a fixed depth. Rows are numbered front
  to back. **Spine:** a truss running front to back.
- **Strip:** the LED line along a truss row's lower chord, lit in the look's
  strip color. _Avoid_: slab, light bar, panel (panel is an interface token).
- **Hero head:** a moving head on the front rows that throws a long beam.
- **Lens:** a head on a rear row, drawn as a glowing point with a short cone.
- **Batten:** a vertical LED bar hung from the end of a truss row.
  _Avoid_: edge bar.
- **Back wall:** the wash at the far end of the room, behind the wordmark.
- **Dark change:** a fixture changing color at zero intensity. A **rolling**
  dark change travels from the front row to the back.
- **Cue:** one of the five moves the hero heads perform. _Avoid_: animation,
  preset.
- **Phrase arc:** a look's build, peak, and breakdown over its 96 bars.
- **Converge:** the cue where the hero beams cross above the wordmark and pool
  on it.

### Phased delivery

Nine tickets in `docs/issues/light-rig-2/`. Each is a vertical slice that
can be seen working. Small PRs from `feat/` branches off `develop`,
squash-merged. Each keeps test, typecheck, lint, and build green. Round one's
ticket 06 merges before slice 1 starts.

| # | Slice | Blocked by |
|---|---|---|
| 1 | **The room.** The new fly space heights, `room.ts`, the bake pass, rows, spines, slabs, aerial perspective, the back wall, and house lights as the bare rig. Replaces the frame. Fixtures keep round one's colors and beams until 2 and 3 land. | Round one 06 |
| 2 | **Six looks and the rolling dark change.** Room and fixture roles, the 18-minute cycle, `interpolateViaNeutral`, the amber guard over every roll sample, and the recolored CSS still. | 1 |
| 2b | **Lit truss replaces the slabs.** Delete the slabs; an LED strip along every truss row, in the look's strip color, dimming with its row in the rolling dark change. Added after slice 2; see Further Notes. | 2 |
| 3 | **Hero heads and lenses.** 16 heads on the front rows, rear-row lenses with the front-to-back chase, and the two haze layers. Static poses only. | 1 |
| 4 | **Battens.** Edge bars become battens hung from the truss rows, with the row chase. | 1 |
| 5 | **Choreography.** `cues.ts`, the five moves, per-head phases, the cue list, the phrase arc, the converge with renderer-side aim, the extended flash and speed guards, and reduce motion holding the converge pose. | 2, 3 |
| 6 | **Phones and the M1 budget.** The scaled phone room checked and tuned as a whole (slices 1 to 5 each build their part at every width), then a measured 4 ms GPU frame on an M1-class machine, applying quarter-res haze and then 0.4 scale if needed. | 4, 5 |
| 7 | **Final checks and docs.** The pixel ceiling check across the new shot set, the shot list, the `ux-redesign.md` and `GLOSSARY.md` updates, and a closing note in this spec on what shipped. | 6 |
| 8 | **Converge payoff.** The converge point in the fly space, the inner-first stagger, a brighter pool, and the gutter sweep. Added after slice 7's checks; see What shipped. | 7 |

Slices 2, 3, and 4 depend only on 1 and touch different parts of the program
and shader, so they can run in parallel.

**What shipped.** All nine slices were built in the order above. 1 to 7 are
merged to `develop`, and 8 is the converge payoff. Choices made
inside the plan, and what is still open:

- **A strip on every truss row.** Slice 2b replaced slice 1's slabs with an LED
  strip along each row (see Further Notes).
- **Battens in the light pass.** The mask's four channels hold truss, strip and
  their two depths, so the light pass draws the 12 battens (at `lg` and up;
  phones have none) from `room.ts` each frame, as it does the lenses. The bake holds only what never changes.
- **Converge.** Slice 8 moved the meeting point up into the fly space. Every
  head aims at the converge point (y 250, 195 and 132 at 1440×900, 1024×768
  and 375×812), so the beams cross in plain view at bar 72 and carry on down.
  The converge move hangs the heads near straight down, and the front row's
  inner heads gather up to 3 bars ahead of the outer ones (see Converge
  stagger). The fastest blended pan over the cycle is 11.89°/s. Crisp beam
  cores still stay out of the wordmark zone. The wordmark's pool is each
  beam's soft cone, widened to 0.4 rad and weighted by the cube of the
  wordmark zone's weight, so it sits off the edge where the 4px step is
  measured. At the converge peaks the pool's brightest pixel is 0.022 to 0.034
  at 1440×900 (0.020 to 0.028 before) and 0.021 to 0.030 at 1024×768 (0.021
  to 0.029), with the worst wordmark edge step 0.0039 against 0.004. On phones
  the wordmark box is too short to take a pool, and the peak there is the back
  wall, about 0.0076 as before.
- **Both budget fallbacks applied.** The haze draws at quarter resolution in its
  own pass, and the desktop render scale is 0.4 × `devicePixelRatio`. Per-frame
  head, lens and batten data is computed on the CPU, and the shader loops are
  unrolled. On an Apple M4 Pro at 1440×900 the GPU frame measured 2.8 ms
  median and 3.1 ms p95, against 6.4 ms and 8.3 ms before the fallbacks.
  Main-thread JS stayed under 1 ms per frame. The renderer chunk is about
  11.6 kB gzipped, against the 12 kB budget.
- **Final checks.** `npm run rig:ceilings` passes all 972 checks: 18 pins (each
  look at mid-hold, at its converge peak, and at the midpoint of its rolling
  dark change) at 1440×900, 1024×768 and 375×812, at the top of the page and
  scrolled into the feed, for both renderers. One live 18-minute cycle was
  sampled at 2 Hz at 1440×900. It showed no amber pixel, and the floor's
  brightest pixel peaked at 0.0075 against its 0.0083 ceiling. The floor and
  the fly space never reversed. The gutter dipped once per look, at bars 64 to
  66, as the outer front beams swept in from the gutters for the converge. That
  is beam motion inside the 12°/s cap, not a fixture flashing. The sample is
  evidence, not the human watch slice 7 asks for. Slice 8 reworked the converge
  and measured the gutters with a pinned sweep (below).
- **The gutters through the converge.** `npm run rig:gutter` pins every
  quarter bar from bar 54 to 74 of each look at 1440×900 and 1024×768. The
  battens' 8-bar chase bottoms out at bar 62 and peaks at bars 66 and 67, so the
  guard compares bars 62 to 74 with the range the gutter covers over bars 54 to
  62 (±30%) instead of with bar 62 alone, and fails any rise and fall of 10% of
  peak inside 1 s. Develop failed it 91 times. A model of the beams' gutter
  light, fit to develop's pixels, named the cause: both pulls. With the weight
  held at 0, the converge pose's 18° inward lean emptied the gutters from about
  bar 67.5 for good. With the pose held, the weight emptied them over bars 67
  to 69.5. Slice 8 dropped the lean and staggers the front row inner-first. The
  outer heads can't arrive later instead, because that breaks 12°/s, and a
  batten lift can't help at bars 66 and 67, where the chase already holds the
  battens at full. The gutters now stay lit through the peak, and 38 failures
  remain. At 1024×768 one small reversal is left, in Cold.
- **Open: one bar of dim gutter at 1440×900.** In Cyan cut, Acid split and Cold
  the gutter still falls to 51% to 62% of its reference low over bars 66 to 67.
  Red room, Green rig and Cold have one reversal near bar 65.5. Cyan cut and
  Violet haze go over the reference high: a spike at bars 64.5 to 65.5 that is
  identical on develop (the slot-4 move still running in the morph's first
  bar), and, in Violet haze, converged beams lighting its dim gutter brighter
  than before. Fixing the bar-66 dip needs a beam that stays in the gutters
  longer than the 12°/s cap allows, or gutter light that isn't a beam or a
  batten. That is a design question for a follow-up.
- **Open: the M1 measurement.** The 4 ms budget was measured on an M4 Pro, not
  an M1. With both fallbacks applied the M4 Pro p95 is 3.1 ms, so an M1 is
  likely close to the budget, but it hasn't been confirmed.

## Testing Decisions

The round-one approach holds: assert what a listener can perceive and what the
safety rules promise. The program is tested as data, components through roles
and names, and pixels in a real browser. Red, green, refactor on every
behavior, per the repo's `/tdd` skill.

### Show program seam (Vitest, pure)

- **Amber exclusion:** every look color passes. For every pair of consecutive
  looks, 100 samples along each room crossfade path pass. In every sample of
  every rolling dark change, each fixture shows either the old color or the
  new one, never a blend.
- **Gamut:** every look color is inside sRGB.
- **Broadcast:** the same time gives the same state. `t` and `t + 1080 s`
  match. The look index changes only at 180 s boundaries, and `change` runs 0
  to 1 across the last 8 bars.
- **Rolling dark change:** row *k* reaches zero half a bar after row
  *k − 1*. Each fixture's color changes only while its row's level is 0. The
  whole roll ends inside the window.
- **Flash guard:** sample a full 1080 s cycle at 60 Hz. For each fixture
  (each head, lens, batten, each row's strip, and the back wall), luminance is
  intensity × Y(color).
  - No sample-to-sample change over 0.01 (no cuts).
  - No pair of opposing changes, each at least 10% of that fixture's peak,
    inside any 1 s window.
- **Speed guard:** pan and tilt of every head stay at or under 12°/s across the
  cycle. With converge weights applied against the room geometry at
  1440×900, 1024×768, and 375×812, the blended angles stay at or under 12°/s
  too.
- **Phrase lock:** cue slots and morphs start and end on bar boundaries, the
  converge always occupies bars 64 to 80, and chases step only on bar
  boundaries.
- **Phrase arc:** rises over bars 0 to 64, holds through the converge, falls
  over bars 80 to 96. Heads join and leave on bar boundaries.
- **Modes:** `still` returns the converge pose at full arc for every time within
  a look. `house` returns heads, lenses, battens, haze, and the back wall at 0,
  and structure at 0.15 in cold white.

### Room geometry seam (Vitest, pure)

- 6 rows at `lg`, 4 below. The front row spans past both viewport edges.
- Row spacing shrinks with depth, and all spines meet at the vanishing point.
- The vanishing point is the center of the wordmark rect.
- The converge point is at the wordmark's horizontal center, in the open fly
  space, with its reach ending above the fly-to-floor feather.
- 16 hero heads at `lg`, 8 below. No battens below `lg`, and at most one per
  48px of front gutter at `lg`.

### Component seam (Testing Library)

Round one's tests stay green. Update the fly space expectations for the new
heights. The rest (scope to `/`, `aria-hidden`, Lights pressed state and
storage, the CSS still in jsdom, no frame loop under reduce motion) is
unchanged.

### Browser seam (real artifact)

- **Pixel ceiling check:** `npm run rig:ceilings` gains these frames: each
  look at mid-hold, the converge peak of each look, and the midpoint of each
  rolling dark change. Run at 1440×900, 1024×768, and 375×812, at the top of
  the page and scrolled into the feed. Every zone stays at or under its
  ceiling, and the floor's lower bounds and edge check still pass.
- **Screenshots:** a `screenshots:pr` shot list with each look at both
  standard widths, a converge peak, a mid-roll frame, Lights off, and reduce
  motion.
- **Performance:** `npm run rig:trace` at 1440×900 on an M1-class machine,
  reported in slice 6's PR. `npm run rig:budget` for the chunk size.
- **Gate per PR:** `npm test`, `npm run typecheck`, `npm run lint`, and
  `npm run build`, plus a Vercel preview.

## Out of Scope

- **Crowd silhouettes.** Still out. The masthead acts as the crowd line. A
  procedural crowd edge in the fly space is a possible follow-up if the room
  still feels unpeopled.
- **Faster motion, beat hits, and drops.** The round-one caps stay as they
  are.
- **Volumetric raymarching.** The depth cues above stand in for it.
- **Structure in the CSS still.** The fallback stays gradients only.
- **Lasers, strobes, blinders, hard cuts, audio, photos, video-wall imagery,
  new runtime dependencies, the rig on other routes, rig color in the
  interface.** As in round one.
- **Orange or amber light anywhere in the room**, including a back wall like
  the orange screens in the reference photos. The amber exclusion rules it out.

## Further Notes

- The reference photos are vocabulary only: a receding truss ceiling, LED
  strips lining the truss, beam fans crossing in haze, and contrasting beam and
  room color. The rig copies no venue, logo, or photo.
- On 2026-12-14, after slice 2 shipped, the slabs were compared with photos of
  Chicago warehouse rigs and matched nothing in them: real rigs line the truss
  itself with LED strips and hang heads from it. Slice 2b replaces the slabs
  with a strip on every truss row. The other option considered, a run of lit
  frames down the center line, was set aside because it would pile up around
  the wordmark, where contrast is tightest, and would bring back the frame.
- Design decisions were settled in a grilling session on 2026-12-12: truss grid
  with slabs, a 400px fly space with the room spilling past the edges, tiered
  hero heads and lenses, six looks with three contrasting, a rolling dark
  change, round-one caps kept, five moves with the wordmark converge, crowd
  kept out, cheap depth cues, a baked structure with a 4 ms M1 budget, a scaled
  phone room, the converge held under reduce motion, the bare rig as house
  lights, the CSS still recolored, hanging battens, and seven slices.
- Three details changed while writing this spec, after checking against
  `color.ts`:
  - The room crossfade goes through a neutral waypoint, not a single straight
    OKLab line. The straight line from deep green to red crosses amber.
  - Cyan and green are capped behind the wordmark, to about 43% and 50% of full
    strength.
  - The look change window grows from 10 s to 8 bars (15 s), so the rolling
    dark change fits with fades long enough to pass the flash guard.
