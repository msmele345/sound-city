# Spec: Light Rig 3 — energy and the LED wall

> Triage label when published to the issue tracker: `ready-for-agent`
>
> Builds on `docs/light-rig-2-spec.md` (round two), which builds on
> `docs/light-rig-spec.md` (round one). Everything there still holds unless
> this spec changes it. The changes are listed under
> [Changes to round two](#changes-to-round-two).

## Problem Statement

Round two's room works. A full 18-minute watch on 2026-12-17 found it
immersive and the color combinations strong. It also found two gaps:

- **Some looks feel idle.** In Red room, Violet haze and Green rig the grid and
  beams are there, but the room reads as a lit 3D grid, not a show. The looks
  that feel alive (Cold, Cyan cut) have white light fanning down through the
  room's color. A trace of the code named four causes:
  - **Beams look like truss.** Only a thin core of each beam, about 7px, carries
    the beam's color. Its glow in the haze takes the room's haze color. In the
    one-color looks a beam is a line the same color and width as a truss spine.
    In Violet haze the beam is dimmer than the haze.
  - **The tilt wave is a still frame.** The renderer aims beams by pan only, and
    tilt only changes how fast a beam fades. The tilt wave fills one 16-bar slot
    in every look, and Violet haze opens and closes on it.
  - **Motion is slow.** Outside the converge, heads average 0.2 to 1.8°/s
    against the 12°/s cap, and half of every slot is an 8-bar morph.
  - **Half the rig is dark for half the look.** Only 8 of 16 heads are lit for
    49% of each look.
- **No LED screens.** Screens hang in nearly every big room, and the rig has
  none. Round two's slabs were the first attempt, and slice 2b removed them.
  They failed because they were tilted in the screen plane (which a one-point
  room can't do), lit at the edges with a dim face, cold white at about 4.5×
  the strips' brightness in every look, uneven in size and spacing, and barely
  fogged by depth.

## Solution

- **Energy within the caps.** Beams light the haze in their own color. Tilt
  past a head's resting tilt swings its beam upstage, so the tilt wave moves.
  The fan and the cross run about twice as fast, morphs halve, and looks open
  with more heads lit. Green rig gains a white fan on its second row.
- **The LED wall.** A band of four sections hung from truss row 1, facing the
  listener. It hangs in all six looks as black slabs and lights only in Violet
  haze, with abstract bands drifting across all four sections behind a fine LED
  dot grid.

Every round-one and round-two cap stays: the zones and ceilings, the amber
exclusion, the motion caps, the flash guard. The room gets livelier inside
them, not by loosening them.

## User Stories

1. As a listener, I want the beams to read as light in the haze, not as more
   lines of truss, so that every look feels like a show.
2. As a listener, I want something to be moving in every look, so that the
   room never feels idle.
3. As a listener, I want white light cutting through the room's color in more
   than two looks, so that the show has the punch of a real night.
4. As a listener, I want to see LED screens in the room, as in the venues it
   stands for, so that the rig feels complete.
5. As a listener, I want the screens to look like real LED walls, bright and
   alive, so that they don't read as stickers or as a frame.
6. As a listener reading recommendations, I want every row, label and control
   to stay exactly as legible as before, so that the room never costs me the
   data.
7. As a listener sensitive to motion or flashing light, I want every new
   element to stay within the existing caps, so that more life never means
   more risk.
8. As a listener with reduce motion on, I want the LED wall lit in its look's
   held frame, so that I see the room at its best.
9. As a listener on a phone, I want the phone room to keep working as it does,
   so that the page doesn't get heavier for me.
10. As a developer or reviewer, I want to watch any stretch of the show live
    on demand, so that I can judge motion without waiting for the broadcast
    clock.

## Implementation Decisions

### Changes to round two

| Round two | Round three |
|---|---|
| A beam's haze glow is the room's haze color | It is the beam's own color, strongest near the lamp, inside the fly space only |
| Tilt changes only a beam's falloff | Tilt past the row's resting tilt swings the beam toward the vanishing point |
| Fan and cross peak around 2.5°/s; 8-bar morphs | About twice as fast (fan ~4.2°/s, cross ~5.0°/s); 4-bar morphs (8 on the converge slot) |
| Looks open with 8 of 16 heads | 12 of 16 (6 of 8 on phones) |
| Green rig: green beams on both rows | Second row cold white |
| No screens | The LED wall: four sections hung from row 1, lit in Violet haze |
| Renderer chunk at most 12 kB gzipped | At most 13 kB |
| Out of scope: "video-wall imagery" | Out of scope: imagery, video, text or logos on the LED wall |
| `?rig-at=` freezes a frame | Adds dev-only `?rig-play=`, which plays on from a point |

### Invariants

`docs/ux-redesign.md` **The rig (sanctioned exception)** keeps invariants 1 to
8. Invariant 8 gains the LED wall: its content colors are rig color, exist only
in the rig module, and pass the amber exclusion. Invariant 7 records the 13 kB
chunk budget.

### Energy

- **Beams in their own haze.** Each hero beam's haze glow takes the beam's own
  color. Near the lamp, and only inside the fly space, it is boosted (the
  prototype used a gain of 6, falling by e every 0.35 of the throw). Further
  down, it keeps the beam's hue at the room haze's brightness, so the gutters
  and the floor get no more light than today. The wordmark pool, the beams'
  fade behind the content column, the ceilings, the wash peak and the headroom
  don't change.
- **Tilt upstage.** Each row has a resting tilt (8° front, 16° second). Tilt
  above it swings the beam's screen direction toward the vanishing point, by
  a weight that reaches about 0.6 at a tilt-wave peak. The converge applies on
  top. The renderer and the speed guard share one aiming function. At or below
  the resting tilt a beam points where it does in round two.
- **Faster moves and fuller openings.** The fan runs on a 12-bar sine pan
  period (4° to 34°, ~4.2°/s peak, staying out of lockstep with the 8-bar
  batten chase) and the cross on a 16-bar sine pan period (±24°, ~5.0°/s peak).
  Both switch from cosine to sine so `cross` clears the 12°/s cap entering the
  converge and `fan` enters bar 64 without pulling the 1024px gutters.
  Non-converge cue slots morph over 4 bars on a cosine ease, while the converge
  slot keeps its 8-bar morph alongside its 8-bar gather and release over bars
  64 to 80. Looks open with 12 base heads (6 on phones), rising to 16 (8) by the
  converge as inner pairs 3/4 (arc 0.75) and 11/12 (arc 1.0) join and leave on
  bar boundaries with a 2-bar cosine fade. Lens brightness scales as
  `0.8 + 0.2 × arc`, giving a 0.28 floor during the hold against the 0.35 chase
  trough.
- **A white fan in Green rig.** A look can set an optional second-row beam
  color. Green rig sets it to cold white. Red room stays one color as its
  identity. Phones draw only the front row, so their Green rig doesn't change.
  The CSS still adds the second row's fans, half a step between the front
  row's, at lg and up. In the renderer a row of white beams over colored
  lenses (Cold doesn't qualify: its lenses are white too) takes the room
  haze's hue at its own luminance below the fly space, for its cores and its
  far haze glow, so the gutters show no grey. It also lights the wordmark pool
  at 0.4 of a beam's share, which keeps the converge peak's wordmark-to-floor
  step at 0.0031 against the 0.004 limit (0.0041 at full share).

### The LED wall

- **Placement.** Four sections hung from truss row 1, facing the listener, so
  they are axis-aligned rectangles at row 1's depth. They're 2:1 landscape,
  evenly spaced with gaps of about a third of a section's width, and centered
  on row 1 (which, in perspective, is not the viewport's center). About 190×95
  at 1440×900 and 150×75 at 1024×768, hanging just below row 1's hero heads and
  ending above the fly space's feather into the floor. None on phones: the
  phone room's band would be about 25px tall. All geometry comes from the
  viewport and the measured zones, in `room.ts`, like the rest of the room.
  As built (ticket 06): the top hangs 6px below row 1's lowest hero head, the
  bottom stops 2px above the feather, and the sections are the tallest 2:1
  rectangles that fit, so the band is height-bound. That gives 198×99 at
  1440×900 and 129×65 at 1024×768: 1024's fly space leaves only about 72px
  between the heads and the feather, so 150×75 doesn't fit. Viewports whose
  sections would be under 24px tall hang no wall.
- **The converge.** At 1440×900 the converge point sits inside the wall's
  height. The beams cross in front of a section. In the five dark looks the
  crossing reads against a black slab. In Violet haze the content dims toward
  violet's dark end over bars 64 to 80, so the crossing stays the brightest
  thing on screen.
- **Dark (five looks, and Violet haze while its row is dark).** Each face is
  near the page background and hides the truss, strips and lenses behind it.
  A 1 to 2px edge catches the room's haze color at a low level, and fades with
  depth like the truss. Beams and their glow draw in front.
- **Lit (Violet haze).** Soft color bands across all four sections as one
  canvas, blending violet to magenta in linear light, with a cold-white crest
  on each band's leading edge. The bands drift one section width every 2 bars
  and change direction at the start of each 16-bar cue slot. Content never
  sweeps hue, so it can't pass through amber.
- **Dot grid.** Round LED points on a 6 CSS px pitch with about 60% coverage,
  fading with the section's depth. The pitch is fixed in CSS pixels so the
  grid doesn't shimmer at the 0.4× render scale.
- **Brightness.** The wall has its own peak, separate from the strips' and
  battens' LED peak. It starts equal to that (0.19), with the crest capped at
  the beam wash peak (0.3). Raising it later is a one-number change. The
  ticket that lights the wall raises it in steps against the pixel checks and
  the gutter guard and records the highest value that passes. Dot-grid
  coverage is a second dial on perceived brightness.
- **Look changes.** The wall belongs to row 1. It goes dark and comes back with
  row 1 in the rolling dark change, so it lights up entering Violet haze and
  goes dark leaving it, at zero intensity, like any fixture.
- **Reduce motion.** The bands freeze on a fixed frame from the middle of the
  hold, at full level, with a crest in view away from the converge point. The
  beams hold the converge pose in front of it. The two never happen at the
  same moment in the live show; a held frame only has to be the look at its
  best.
- **House lights (Lights off).** Faces dark; the edge shows under the 15%
  cold-white work light, like the truss.
- **CSS still.** Unchanged. The wall is WebGL only, like the rest of the
  structure.
- **Rendering.** The mask's four channels are full, so the light pass draws the
  sections each frame from `room.ts`, as it does the battens and lenses.

### Module layout

| File | Change |
|---|---|
| `led-wall.ts` | New. The wall's content as a pure function of position along the wall and show time: bands, crest, slot flips, converge dip, the held reduce-motion frame. |
| `room.ts` | The four sections; the per-row resting tilt; the tilt-upstage aim. |
| `looks.ts` | Optional second-row beam color; the LED wall's colors on Violet haze. |
| `program.ts` | `?rig-play=`; faster moves, 4-bar morphs (8 on converge), 12-head openings; the wall's level per row. |
| `cues.ts` | Move speeds and morph length. |
| `webgl-renderer.ts` | Beam-colored haze; the tilt swing; the LED wall. |

Add `led-wall` to the ESLint `no-restricted-imports` rule, next to `cues` and
`room`.

### Budgets

The renderer chunk's budget rises from 12 kB to 13 kB gzipped. Round two left
11.6 kB used, the prototype of the energy changes reached 11.9 kB, and the
LED wall won't fit under 12 kB. The chunk loads lazily after the page is
interactive, so 1 kB gzipped is negligible for load time. If the chunk grows
past 13 kB in a later round, the next step is minifying the shader strings at
build time, not raising the budget again. The GPU budget (4 ms at 1440×900 on
an M1-class machine) is unchanged.

### Glossary

Add to the Interface section of `GLOSSARY.md`:

- **LED wall:** the band of four sections hung from truss row 1, facing the
  listener. Dark in every look but Violet haze. _Avoid_: screen (the display),
  slab, panel (an interface token), video wall.
- **Section:** one of the LED wall's four parts.
- **Resting tilt:** a hero row's tilt at rest. Tilt above it swings the beam
  upstage.

### Phased delivery

Seven tickets in `docs/issues/light-rig-3/`. Small PRs from `feat/` branches
off `develop`, squash-merged, each keeping test, typecheck, lint and build
green.

| # | Ticket | Blocked by |
|---|---|---|
| 1 | Play from a point in the show | None |
| 2 | Beams light the haze in their own color | 1 |
| 3 | Tilt the beams upstage | 1 |
| 4 | Faster moves, fuller openings | 3 |
| 5 | A white fan in Green rig | 2 |
| 6 | The dark LED wall | 1 |
| 7 | Violet haze lights the LED wall | 6, 2 |

2, 3 and 6 can run in parallel once 1 lands.

A prototype of 1 to 3 and 5 is parked on `proto/rig-idle-looks` (commit
`48d42d1`). It is a reference, not code to merge: the tickets are built
test-first.

## Testing Decisions

The round-one and round-two approach holds: assert what a listener can perceive
and what the safety rules promise. The program is tested as data, components
through roles and names, and pixels in a real browser.

- **Flash guard.** The LED wall joins it as cells: the content function is
  sampled at 8 columns per section (32 cells) over the full cycle at 60 Hz,
  with the same rules (no step over 0.01 per sample, no pair of opposing
  changes each at least 10% of peak inside 1 s). The wall's level per row joins
  the fixture list.
- **Speed guard.** Blended angles include the tilt swing and the converge, at
  1440×900, 1024×768 and 375×812.
- **Amber.** The new colors (Green rig's second-row cold white, the wall's
  violet, magenta and cold white) join the named colors, so the gamut, amber
  and pair tests cover every pair that can share the screen.
- **Room geometry.** Four sections at 1440×900 and 1024×768, none on phones;
  centered on row 1; inside the open fly space and above the feather.
- **Shader matches function.** A pinned browser check samples wall pixels in
  Violet haze and compares them with `led-wall.ts`.
- **Pixel ceiling check and gutter guard.** Every ticket passes `rig:ceilings`
  at every pin, all three widths, top and scrolled, both renderers, and
  `rig:gutter` with no new failures.
- **Budget.** `rig:budget` against 13 kB.

## Out of Scope

- **Imagery, video, text or logos on the LED wall.** Its content is generated
  abstract bands only. The rig still copies no venue, logo or photo.
- **The LED wall on phones, in the CSS still, or lit in any look but Violet
  haze.**
- **Brighter LED wall at launch.** It ships at the LED peak; raising it is a
  later one-number change, informed by the recorded headroom.
- **A dedicated multi-beam fan fixture.** The existing heads carry the fan.
- **Everything round two put out of scope** still is: crowd silhouettes,
  movement past the caps, beat hits and drops, raymarching, structure in the
  CSS still, lasers, strobes, blinders, cuts, audio, new runtime dependencies,
  the rig on other routes, rig color in the interface, and orange or amber
  light anywhere in the room.

## Further Notes

- Decisions on the LED wall were settled in a grilling session on 2026-12-17.
- Round two's slabs are recorded in `light-rig-2-spec.md` (Further Notes) and
  in commits `a8c1794` (added), `cf027c4` (recolored) and `593be91` (removed).
- The idle-look causes were measured from `develop` at `9ab3c67`.
