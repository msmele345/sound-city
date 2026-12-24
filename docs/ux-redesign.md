# UX Redesign — Industrial Warehouse System

> Terms (rule, quiet button, rig, look, batten and so on) are defined in
> [GLOSSARY.md](../GLOSSARY.md#interface). This file holds how they behave.

> **For future agents:** This redesign was **not part of the original MVP plan**
> (`plans/sound-city-mvp.md`). It was introduced after a design critique and
> then evolved across the public views ([issue #31](https://github.com/msmele345/sound-city/issues/31))
> and admin views (`docs/admin-ux-refresh-spec.md`).
> Read this before touching `src/components/dashboard/`, `src/components/admin/`,
> `src/components/ui/`, `src/app/admin/`, `src/app/globals.css`, or
> `src/app/layout.tsx` so you don't unknowingly revert the design language.

## Why this happened

The initial dashboard implementation was functional and accessible but was
textbook **"AI slop"**: dark mode with radial glow blooms, Inter, five random
neon-`300` accent colors, every section wrapped in a card (cards nested inside
cards), a hero-metric stat grid, generic drop shadows, and a hardcoded rainbow
gradient block. A design critique flagged that for a **Chicago underground
house/techno** audience this read like a generic SaaS analytics tool — it had
the wrong soul and would fail the target user's authenticity test.

A redesign direction was chosen deliberately (not guessed):

- **Aesthetic lane:** Industrial warehouse — concrete-and-steel functionalism.
- **Risk budget:** "Confident but legible" — a bold, distinctive frame around
  calm, instantly-scannable event data. This is a tool people use weekly to
  find events; the *data* must never become hard to read for the sake of style.

## The design system (preserve these invariants)

Tokens live in `src/app/globals.css` under `@theme`. Use the token utilities
(`bg-bg`, `text-ink`, `border-rule`, `text-signal`, `font-display`,
`font-mono`, `text-label`, `text-meta`, `text-body`) — **do not** hardcode hex
values or reach for arbitrary Tailwind colors.

- **Palette:** near-monochrome, cold-tinted concrete neutrals (hue ~250),
  defined in OKLCH. Exactly **one** signal color: sodium-vapor hazard amber
  (`--color-signal`). It is reserved for match scores, the active nav item,
  section index tags, and focus rings. Adding a second accent color breaks the
  system.
- **Type:** `Anton` (condensed industrial signage — display/headings only),
  `Archivo` (engineered grotesque — body/UI), `IBM Plex Mono` (data: times,
  match scores, labels). The monospace is **intentional** (spec-sheet concept),
  not a lazy default — keep it for labels and data, not prose. Fonts are loaded
  via `next/font/google` in `src/app/layout.tsx`. A **12px type floor** applies:
  `--text-label` is 12px, `--text-meta` is 13px, and `--text-body` is 16px.
  Uppercase mono is for labels and data only (dates, times, scores, counts).
  Venue signal values, recommendation reasons, bios, and source names use
  sentence-case sans.
- **Layout:** **No cards.** Hierarchy comes from structural rules
  (`border-rule` / `border-rule-strong`), scale contrast, and value — not
  containers or shadows. Square corners, no drop shadows, no glassmorphism, no
  glow. Desktop layout is decided first; phones get one column.
- **Routes:** five public views under one shell (`PublicShell`): **For You**
  (`/`), **Events** (`/events`), **Artists** (`/artists`), **Venues**
  (`/venues`), and **Saved** (`/saved`). The home side column also has **Next
  up** and the weekly **Artist Showcase**. Section headings may be renamed;
  the names above are the current contract, covered by
  `src/components/dashboard-shell.test.tsx`. Admin is a footer link, not a nav item.
- **Admin routes:** three maintainer views under one shell (`AdminShell` in
  `src/app/admin/layout.tsx`): **Catalog** (`/admin`), **Review Queue**
  (`/admin/review`), and **Sources** (`/admin/sources`). `AdminShell` renders a
  compact `Sound City / Admin` masthead with live operational counts (hidden
  while loading or failed), a quiet link back to `/`, a sticky nav with
  `aria-current="page"` and a live pending review count badge, and a footer
  **Lock** button whenever a maintainer secret is stored in session storage.
- **Shared primitives:** `Button` (quiet and pressed), `Chip`, `SegmentedControl`,
  `SectionMark`, `LoadingRows` (public skeletons plus `admin-record`,
  `admin-run`, `admin-health`, `admin-lane`, and `admin-source-target`),
  `LoadError`, `SourceTrustLine`, the `motion` helper, and the `format` helpers
  (including Chicago-timezone admin timestamps and plain admin status copy)
  live in `src/components/ui/`, shared by public and admin views. That layer
  must not import from view folders (lint enforces this). Admin form and
  workflow primitives (`Field`, `SelectField`, `SegmentedField`,
  `ToggleChipField`, `ReadOnlyField`, `TextAreaField`, `Disclosure`,
  `FormGrid`, `SubmitButton`, `DeleteConfirm`, and `CreateRecordForm` /
  `EditRecordForm`) live in `src/components/admin/` and compose
  `src/components/ui/`. The known Chicago style list is `chicagoStyleOptions`
  in `src/lib/chicago-styles.ts`. `EventRow` (recommendation, feed, compact, and
  saved) stays with the public views.
  `Button` has one disabled style for pending and unavailable actions: faint
  ink (still AA), a dashed rule, no hover change, and no press feedback.
  Loading lists use `LoadingRows` (skeleton geometry plus a screen-reader
  status). Failures use `LoadError` with Retry. Taste controls sit behind the
  Tune disclosure. Style options stay checkboxes; vibe, venue size, and start
  time are radio groups.
- **Motion:** the page-load `rise` stays (transform/opacity only, ease-out-expo,
  staggered). Small interaction feedback is also allowed: a press on buttons,
  a confirm on Save, and a row exit on Dismiss. Those use transform and opacity
  only, stay under 200ms, and are disabled under `prefers-reduced-motion`.
  Don't add scattered micro-animations or animate layout properties.
- **Accessibility:** `<main id="content">` is the skip-link target and stays
  mounted even when admin is locked behind the shared unlock form. Route
  changes, unlocking, and locking move focus to the visible view heading
  (`scroll-mt-24` keeps focused headings clear of the sticky nav). The match
  meter keeps `sr-only` text so the score survives without color. Faint text
  stays at least 4.5:1 on both background tokens. Every button, chip, segmented
  option, link-style action, and disclosure keeps at least a 36px pointer
  target and a 44px touch target (`16px` sans text inside form controls so
  phones do not zoom).
- **Admin accessibility & safety:** `AdminShell` exposes one polite `status`
  region for routine progress and completions in plain wording and one
  assertive `alert` region for action failures (including `401` and `409`);
  initial load failures render one `LoadError` + `Retry` per failed dataset
  without duplicating into the shell alert bar. Operational health warnings on
  source targets render as static high-contrast callouts without live regions or
  a second accent color. Every `section[aria-labelledby]` points to a real
  heading inside that section, and section index markers are unique and
  ordered per route (`Catalog / 01–02`, `Review / 01–02`, `Sources / 01–02`).
  All destructive admin actions use an inline two-step `DeleteConfirm`
  (`Delete` -> `Confirm delete` + `Cancel`, Escape closes, focus starts on
  `Cancel` and moves to the nearest surviving section heading after deletion)
  rather than `window.confirm`.

### Hard "do not reintroduce" list

Inter / system fonts · dark-glow gradients · multiple neon accents · cards or
nested cards · the hero-metric stat-grid template · generic drop shadows ·
glassmorphism · gradient text · decorative rainbow gradients · eyebrow kickers
that merely restate the heading.

The bans on glow, gradients, and neon accents apply to the **interface**: every
element a listener reads or uses. The rig (below) is the only place light is
drawn, and it never lends its color or glow to an interface element.

## The rig (sanctioned exception)

The **rig** is a light show drawn behind the For You view (`/`): a **room** of
truss rows and spines in one-point perspective in the **fly space** above the
masthead, an LED **strip** lit in the look's color along every truss row,
**hero heads** on the front rows throwing beams the full height of the
viewport, **lenses** glowing on the rear rows, **battens** hung from both ends
of every truss row down the side walls and the gutters, the **LED wall**
(four dark **sections** hung from truss row 1, facing the listener, at `lg` and
up only), and two drifting layers of haze. The LED wall is dark in every look:
its face hides the truss, strips and lenses behind it, a 1 to 2px edge catches
the room's haze color (and the work light under house lights), and the hero
beams draw in front of it. It goes dark and returns with row 1 in the rolling
dark change. The CSS still has no LED wall. Each beam lights the haze in its
own color, brightest near its lamp inside the fly space; below the fly space its glow is no brighter
than the room haze. In Green rig the second hero row throws cold-white beams
over the green front row (desktop only: phones draw the front row alone);
below the fly space those white beams take the room haze's hue at their own
brightness, so the gutters stay green. It is the one sanctioned exception to
the no-glow rule. The full design is in
[`docs/light-rig-spec.md`](light-rig-spec.md) and
[`docs/light-rig-2-spec.md`](light-rig-2-spec.md), and the code lives
in `src/components/dashboard/rig/`. These invariants hold:

1. **Scope.** The rig renders on `/` only. It is `aria-hidden`, has
   `pointer-events: none`, takes no tab stops, and sits under the grain and the
   content. Layer order: body background, the rig (`fixed`, `z-index: 0`), the
   concrete grain (`body::before`, `z-index: 1`), then content (`z-10`).
2. **Rig color stays in the rig.** Rig colors exist only as data in the rig
   module. They are not Tailwind tokens, and no interface element uses them.
   No interface element gets glow, a text shadow, or a gradient because of the
   rig. Lint blocks imports of `rig/looks`, `rig/color`, `rig/cues`,
   `rig/room`, and `rig/webgl-renderer` from outside the rig folder.
3. **Zone ceilings.** The background behind interface elements never exceeds
   its zone's luminance ceiling: none in the open zones (the fly space and the
   gutters), 0.231 behind the wordmark, 0.110 behind the hazard stripe, and
   0.0083 on the **floor** (everything else inside the content column), which
   keeps `ink-faint` at 4.5:1. Soft edges fall inside the zone with the higher
   ceiling and blend smoothly between ceilings instead of cutting along a
   straight line. The WebGL renderer enforces this per pixel with a soft clamp.
   The CSS still paints the open zones plus a floor tint in the current look's
   haze color whose peak luminance is clamped to the floor ceiling (with
   headroom), so it holds the floor by construction too.
4. **Amber exclusion.** No rig color has a hue from 39° to 89° (signal hue 64°,
   ±25°) at OKLCH chroma 0.03 or more, including every frame of a look change
   and every additive mix of two lights that can share the screen. Signal
   amber stays the only interface accent.
5. **Motion caps.** No cuts. No fixture brightness reverses within 1 second.
   Looks change over an 8-bar window (15 s) and hold for 3 minutes. Fixtures
   change color only at zero intensity. Beam pan and tilt stay at or under
   12° per second for every head, measured on the aimed beam with the tilt
   swing upstage and the wordmark converge both applied. Chases
   step at most once per bar. No strobes, blinders, or beat pulses.
6. **Listener control.** Reduce motion gets a still frame with no fade: the
   look's converge pose at full phrase arc, beams crossing in the fly space
   above the wordmark and pooling on it. The
   Lights button gets **house lights**. Both react live, with no reload.
7. **Cost.** Render below device resolution (0.4 × devicePixelRatio on
   desktop, 0.3 × on phones), at most 30 fps. Pause when the tab is hidden. On
   phones, stop once the stage scrolls away. The renderer is lazy-loaded, and
   its chunk stays at most 13 kB gzipped (raised from 12 kB in light rig 3:
   see the spec's Budgets section).
8. **No new interface color.** The room's back wall, strips, and lenses are rig
   color. Like every rig color, they exist only in the rig module and pass the
   amber exclusion.

The fly space (`min(42vh, 400px)` at `lg` and up, `min(32vh, 260px)` below) is
part of the layout on first paint, so the rig arriving never shifts anything.
Events, Artists, Venues, and Saved have no rig and no fly space.
`?rig-at=<seconds>` pins the **broadcast program** time outside production
(`?rig-at=200` shows Cyan cut). See
[screenshot-fixture.md](screenshot-fixture.md#pinning-the-rig-with-rig-at) for
the look windows and the pins the shot lists use. `?rig-play=<seconds>`, also
dev only, starts the show at that point and plays on (see
[Playing the rig from a point](screenshot-fixture.md#playing-the-rig-from-a-point-with-rig-play)).

**Renderers.** After mount, the rig draws with a lazily loaded WebGL2 renderer
(`rig/webgl-renderer.ts`, about 12.9 kB gzipped against a 13 kB budget). The CSS still takes over when
WebGL2 is missing, the chunk fails to load, or the context is lost, and WebGL
takes back over when the context is restored. `data-rig` on the layer names the
renderer: `pending` (the dark room while the chunk loads), `webgl`, or `still`.
jsdom has no WebGL2, so component tests get the still.

- **Zones** are marked in `PublicShell`: `data-rig-column` on the content
  column (the floor is its content box), and `data-rig-zone` set to `open` (the
  fly space), `wordmark` (the `Sound City` h1), and `stripe` (the hazard
  stripe). `rig/zones.ts` measures them every frame. `data-rig-stage` marks the
  fly space and the large masthead, the **stage** that phones watch (below).
  Keep these attributes when the masthead or column changes, or the ceilings
  stop following the layout.
- **Ceilings** come from `rig/ceilings.ts`, which mirrors the theme tokens.
  `ceilings.test.ts` fails when the mirror drifts from `globals.css`. Tokens are
  measured as the screen shows them, clipped to sRGB: signal amber is slightly
  out of gamut. The shader aims at 85% of each ceiling (`renderHeadroom`), so
  8-bit rounding and the grain overlay still land under it.
- **The canvas is opaque**, so the shader repaints the body background (`bg`,
  then `bg-deep` over the last 40% of the body). If the body background in
  `globals.css` changes, change the shader too.
- **Phones.** Below `lg` (1024px, `lgMinWidthPx` in `rig/zones.ts`) the backing
  store is `0.3 × devicePixelRatio` instead of the desktop's `0.4`, and there
  are no battens. An
  `IntersectionObserver` watches the stage. Once both stage elements have left
  the viewport, the rig draws one frame of the page as it then lies, which is
  floor everywhere, and stops. Scrolling the feed draws nothing; a resize
  redraws that floor once. When either comes back, the show resumes at the
  current broadcast time. At `lg` and up the gutters stay lit, so the rig keeps
  rendering while scrolled.
- **Cost checks.** `npm run rig:budget` checks the renderer chunk against 13 kB
  gzipped and that no route's first-load JS includes it. `npm run rig:trace`
  records a Chrome trace of the live show across a converge peak and a rolling
  dark change and reports main-thread JS and GPU time per frame at 1440×900,
  then checks the phone layout and stop at 375×812. The haze draws at quarter
  resolution in its own pass and upsamples into the light pass. See
  [screenshot-fixture.md](screenshot-fixture.md#rig-cost-checks).
- **Pixel check.** `npm run rig:ceilings` hides the interface with
  `visibility: hidden`, pins each look at mid-hold and at its converge peak,
  and the midpoint of each rolling dark change, and checks the brightest pixel in every zone against its
  ceiling, the median luminance in the top 32px of floor against its lower
  bound, and 4px luminance steps across every zone edge at
  1440×900, 1024×768, and 375×812, at the top of the page and scrolled into the
  feed, for both renderers. See
  [screenshot-fixture.md](screenshot-fixture.md#rig-pixel-ceiling-check).
- **Behavior and live cycle checks.** `npm run rig:behavior` checks invariants
  1, 6 and 7 in a real browser at all three widths: the rig is never announced or
  focusable, every control works through it while the show runs, and Lights
  off, a hidden tab, reduce motion and a missing WebGL2 behave as above.
  `npm run rig:cycle` watches one live 18-minute cycle and fails on amber
  anywhere, on the floor passing its ceiling, and on the floor flickering.
  `npm run rig:gutter` pins the converge's bars and checks that the gutters
  stay lit and don't reverse. See
  [screenshot-fixture.md](screenshot-fixture.md#rig-behavior-and-live-cycle-checks).
  Run both before a rig change ships. They don't replace the human watch and
  the screen-reader listen.

### Rig numbers

What each term means is in [GLOSSARY.md](../GLOSSARY.md#light-rig). These are its
numbers as built. The code in `rig/` wins if they disagree.

- **Broadcast program:** 18 minutes, a pure function of wall-clock time. Six
  looks, 96 bars (3 minutes) each. A look changes to the next over its last 8
  bars by a rolling dark change, half a bar per row, while the room's haze
  crossfades through neutral underneath.
- **Room:** 6 truss rows at `lg` and up, 4 below. The front row runs off both
  screen edges and the rear rows fade into the haze. The back wall takes the
  look's back-wall color, stays under the wordmark's ceiling, and is off in
  house lights.
- **Hero heads:** on the front two rows at `lg` and up, the front row below.
  Each carries its own pan, tilt, intensity and converge weight.
- **Resting tilt:** 8° on the front row, 16° on the second. Tilt above it
  swings the beam about 60% of the way to the vanishing point at a tilt-wave
  peak, and the converge applies on top. At or below it a beam points along
  its pan alone, so only the tilt wave swings.
- **Lenses:** fade toward the haze color with depth and chase from the front
  row to the back, one step per bar.
- **Battens:** one at each end of every row, lit in the look's batten color.
  Rear battens are shorter, closer to the center and fade toward the haze
  color. The front ones run down the open gutters below the fly space, at most
  one per 48px of gutter, and never enter the content column. They chase from
  the front row to the back, one row per bar. None below `lg`.
- **LED wall:** four 2:1 landscape sections, a third of a section's width
  apart, just below row 1's hero heads and above the fly space's feather into
  the floor. It is centered on row 1, which in perspective is not the center
  of the screen.
- **Haze:** a larger near layer drifts over 32 bars and a finer far layer over
  64.
- **Cues:** six 16-bar slots per look. Non-converge slots morph from the move
  before over their first 4 bars; the converge morphs over its 8-bar gather.
- **Phrase arc:** rises over bars 0 to 64, holds through the converge, and
  falls into the look change.
- **Converge:** bars 64 to 80 of every look, crossing at the converge point at
  bar 72. The front row's inner heads gather first.
- **Rolling dark change:** strips, hero heads, battens and the LED wall each go
  dark and return with their own row.
- **House lights:** truss rows and spines at 15% in cold white, with no strips,
  battens, hero heads, lenses or haze.

### The Lights button

The **Lights** button sits in the large masthead next to the manifest readout.
It is the shared `Button`, `pressed` when on and `quiet` when off, always named
Lights, with `aria-pressed` for the state. The choice lives in localStorage
under `sound-city.lights.v1` (`rig/use-lights.ts`), read before the rig lights,
so a listener who turned it off never sees the show. Turning it back on fades
the show up as on arrival. Shots at one width share a page in
`screenshots:pr`, so a shot list that toggles Lights must check the current
state before clicking.

## What changed after the first redesign

The optional follow-ups from the first pass are done. The list below is the
record of those rules, not a backlog:

- Navigation is real routes, with the current page marked and a sticky bar.
  The large wordmark is home only.
- Every event row can be saved, dismissed, or marked attended. Dismiss can be
  undone. Saved events have their own view.
- Loading lists are skeleton rows that match the loaded geometry, and a
  screen-reader status still announces loading. An empty night says "Nothing
  on tonight" and links to the next date that has events. A failed fetch has
  Retry.
- Match scores read as percentages. Sources use a short site name. Reasons are
  plain sentences. The feed is grouped by day, with Tonight and Tomorrow labels.
- The admin surface shares `src/components/ui/`, splits into Catalog (`/admin`),
  Review Queue (`/admin/review`), and Sources (`/admin/sources`) under
  `AdminShell`, uses collapsed create/edit disclosures, catalog-aware pickers,
  Chicago event times, two-step inline deletes, skeleton loading states, and
  per-region `Retry`.

When extending the UI, match this system. If a change would touch the design
language, re-read this file and the critique rationale first.
